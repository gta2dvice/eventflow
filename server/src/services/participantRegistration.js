import { createHash, randomBytes } from 'node:crypto';
import mongoose from 'mongoose';
import { newTicket } from './ticketCredentials.js';
import { validateRegistrationAnswers } from '../../../shared/registrationForm.mjs';
import { Event } from '../models/Event.js';
import { Registration } from '../models/Registration.js';
import { TicketCategory } from '../models/TicketCategory.js';
import { ApiError } from '../utils/http.js';
import { capacityView, loadInventory, registrationState } from './eventCapacity.js';
import { registrationFormToken } from './eventPublishing.js';

function submissionHash({ ticketId, formToken, responses }) {
  const entries = Object.keys(responses).sort().map((id) => [id, responses[id]]);
  return createHash('sha256').update(JSON.stringify([ticketId.toLowerCase(), formToken, entries])).digest('hex');
}

function participantDetails(fields, answers) {
  const details = {};
  const keys = { name: 'participantName', email: 'participantEmail', phone: 'participantPhone' };
  for (const { fieldId, participantProperty } of fields) {
    const key = keys[participantProperty];
    if (key && typeof answers[fieldId] === 'string') details[key] = answers[fieldId];
  }
  if (details.participantEmail) details.participantEmail = details.participantEmail.toLowerCase();
  return details;
}

function receipt(registration, ticketName, eventName) {
  return { registrationId: registration.registrationId, registeredAt: registration.registeredAt, ticketName, eventName,
    ticketPath: registration.ticketToken ? '/ticket/' + registration.ticketToken : undefined,
    confirmationStatus: registration.confirmationStatus };
}

export async function saveRegistration(slug, input, emailEnabled, session, demoGenerated = false) {
  const event = await Event.findOne({ slug, publishingStatus: 'published' })
    .select('name publishingStatus registrationStatus maxCapacity registrationCount registrationStartsAt registrationEndsAt endsAt registrationFields').session(session).lean();
  if (!event) throw new ApiError(404, 'Event not found.');

  const requestHash = submissionHash(input);
  const previous = await Registration.findOne({ event: event._id, requestKey: input.requestKey })
    .select('registrationId registeredAt confirmationStatus ticketCategory +requestHash +ticketToken').session(session).lean();
  if (previous) {
    if (previous.requestHash !== requestHash) throw new ApiError(409, 'This request already saved a registration. Retry with the original answers to recover the receipt.');
    const ticket = await TicketCategory.findOne({ _id: previous.ticketCategory, event: event._id }).select('name').session(session).lean();
    return { registration: previous, eventName: event.name, ticketName: ticket?.name, created: false };
  }

  const fields = event.registrationFields ?? [];
  if (!fields.length || registrationFormToken(fields) !== input.formToken) {
    throw new ApiError(409, 'The registration form changed. Reload the event and try again.');
  }
  const { answers, errors, unknown } = validateRegistrationAnswers(fields, input.responses);
  if (unknown || Object.keys(errors).length) throw new ApiError(400, 'Check your registration answers.', errors);

  const inventory = (await loadInventory([event], session)).get(String(event._id));
  const capacity = capacityView(event, inventory);
  const now = new Date();
  const state = registrationState(event, capacity, now);
  if (state !== 'open') {
    const message = { upcoming: 'Registration has not opened yet.', closed: 'Registration is closed.', 'sold-out': 'This event is sold out.' };
    throw new ApiError(409, message[state]);
  }
  const ticket = capacity.tickets.find(({ id }) => String(id) === input.ticketId.toLowerCase());
  if (!ticket?.available) throw new ApiError(409, 'This ticket is unavailable. Choose another category.');

  // The transaction writes both inventory documents before inserting the registration.
  const eventWrite = await Event.updateOne({
    _id: event._id, publishingStatus: 'published', registrationStatus: 'open',
    registrationStartsAt: { $lte: now }, registrationEndsAt: { $gt: now }, maxCapacity: { $gt: capacity.registered },
  }, { $set: { registrationCount: capacity.registered + 1 }, $inc: { __v: 1 } }, { session });
  if (eventWrite.matchedCount !== 1) throw new ApiError(409, 'Event availability changed. Reload the event and try again.');

  const ticketWrite = await TicketCategory.updateOne({
    _id: ticket.id, event: event._id, active: { $ne: false }, capacity: { $gt: ticket.registered },
  }, { $set: { registrationCount: ticket.registered + 1 }, $inc: { __v: 1 } }, { session });
  if (ticketWrite.matchedCount !== 1) throw new ApiError(409, 'Ticket availability changed. Reload the event and try again.');

  const participant = participantDetails(fields, answers);
  const confirmationStatus = participant.participantEmail ? (emailEnabled ? 'pending' : 'unavailable') : 'not-requested';
  const [registration] = await Registration.create([{
    event: event._id, ticketCategory: ticket.id, registrationId: `EF-${randomBytes(12).toString('hex').toUpperCase()}`,
    ...newTicket(), requestKey: input.requestKey, requestHash, fieldSnapshot: fields, responses: new Map(Object.entries(answers)),
    ...participant, confirmationStatus, ...(demoGenerated && { demoGenerated: true }),
  }], { session });
  return { registration, eventName: event.name, ticketName: ticket.name, created: true };
}

export async function registerParticipant(slug, input, email) {
  let result;
  try {
    result = await mongoose.connection.transaction((session) => saveRegistration(slug, input, email.enabled, session), {
      readPreference: 'primary', readConcern: { level: 'snapshot' }, writeConcern: { w: 'majority' },
    });
  } catch (error) {
    if (error.code === 20) throw new ApiError(503, 'Registration requires a MongoDB replica set. Please contact the event organizer.');
    throw error;
  }

  const { registration, eventName, ticketName, created } = result;
  if (created && registration.confirmationStatus === 'pending') {
    try {
      const mail = await email.sendConfirmation({ to: registration.participantEmail, participantName: registration.participantName,
        registrationId: registration.registrationId, ticketToken: registration.ticketToken, eventName, ticketName });
      registration.confirmationStatus = mail.accepted?.length ? 'sent' : 'failed';
    } catch {
      registration.confirmationStatus = 'failed';
    }
    try {
      await Registration.updateOne({ _id: registration._id }, { $set: { confirmationStatus: registration.confirmationStatus } });
    } catch {
      console.error('Could not store the registration email status.');
    }
  }
  return { created, receipt: receipt(registration, ticketName, eventName) };
}
