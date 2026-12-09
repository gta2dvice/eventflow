import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import test from 'node:test';
import mongoose, { Types } from 'mongoose';
import { validateRegistrationAnswers } from '../../shared/registrationForm.mjs';
import { Event } from '../src/models/Event.js';
import { Registration } from '../src/models/Registration.js';
import { TicketCategory } from '../src/models/TicketCategory.js';
import { registrationFormToken } from '../src/services/eventPublishing.js';
import { registerParticipant } from '../src/services/participantRegistration.js';
import { participantRegistrationInput } from '../src/utils/participantRegistrationValidation.js';

const fields = [
  { fieldId: 'name', label: 'Name', type: 'short-text', required: true, participantProperty: 'name' },
  { fieldId: 'email', label: 'Email', type: 'email', required: true, participantProperty: 'email' },
  { fieldId: 'interests', label: 'Interests', type: 'checkbox', required: true, options: ['Talks', 'Workshops'] },
  { fieldId: 'people', label: 'People', type: 'number' },
  { fieldId: 'day', label: 'Day', type: 'date' },
];
const responses = { name: ' Visitor ', email: 'Visitor@example.test', interests: ['Workshops', 'Talks'], people: '3.5', day: '2032-02-29' };

test('registration answers normalize valid data and reject invalid or unknown questions', () => {
  const checked = validateRegistrationAnswers(fields, responses);
  assert.equal(checked.answers.name, 'Visitor');
  assert.equal(checked.answers.people, 3.5);
  assert.deepEqual(checked.answers.interests, ['Talks', 'Workshops']);
  assert.equal(checked.answers.day, '2032-02-29');
  assert.equal(Object.keys(checked.errors).length, 0);
  const invalid = validateRegistrationAnswers(fields, { email: 'one@example.test,two@example.test', interests: ['Talks', 'Talks'], people: 'Infinity', day: '2031-02-29', extra: 'answer' });
  assert.deepEqual(Object.keys(invalid.errors), ['name', 'email', 'interests', 'people', 'day']);
  assert.equal(invalid.unknown, true);
  const payload = { ticketId: String(new Types.ObjectId()), requestKey: randomUUID(), formToken: registrationFormToken(fields), responses };
  assert.equal(participantRegistrationInput.safeParse(payload).success, true);
  assert.equal(participantRegistrationInput.safeParse({ ...payload, registrationCount: 0 }).success, false);
  assert.equal(participantRegistrationInput.safeParse({ ...payload, responses: { constructor: 'invalid' } }).success, false);
  assert.notEqual(registrationFormToken(fields), registrationFormToken(fields.slice(1)));
});

function query(result) {
  return { select() { return this; }, sort() { return this; }, session() { return this; }, lean() { return this; },
    then(resolve, reject) { return Promise.resolve(result).then(resolve, reject); } };
}

function fixture(t, { failTicket = false, failMail = false } = {}) {
  const event = { _id: new Types.ObjectId(), name: 'Workshop', publishingStatus: 'published', registrationStatus: 'open',
    registrationFields: fields, maxCapacity: 3, registrationCount: 0, registrationStartsAt: new Date(Date.now() - 60000),
    registrationEndsAt: new Date(Date.now() + 60000), endsAt: new Date(Date.now() + 120000) };
  const ticket = { _id: new Types.ObjectId(), event: event._id, name: 'General', capacity: 5, registrationCount: 0 };
  const stale = { _id: { event: event._id, ticket: ticket._id }, count: 2 };
  const session = {};
  let committed = false;
  let stored;
  t.mock.method(mongoose.connection, 'transaction', async (callback) => {
    const result = await callback(session);
    committed = true;
    return result;
  });
  t.mock.method(Event, 'findOne', () => query(event));
  t.mock.method(TicketCategory, 'find', () => query([ticket]));
  t.mock.method(TicketCategory, 'findOne', () => query(ticket));
  t.mock.method(Registration, 'aggregate', () => ({ async session() { return [stale]; } }));
  t.mock.method(Registration, 'findOne', () => query(stored));
  const eventWrite = t.mock.method(Event, 'updateOne', async () => ({ matchedCount: 1 }));
  const ticketWrite = t.mock.method(TicketCategory, 'updateOne', async () => ({ matchedCount: failTicket ? 0 : 1 }));
  const create = t.mock.method(Registration, 'create', async ([input]) => {
    const registration = new Registration({ ...input, registeredAt: new Date() });
    await registration.validate();
    stored = registration.toObject();
    return [stored];
  });
  t.mock.method(Registration, 'updateOne', async (_filter, update) => Object.assign(stored, update.$set));
  const email = { enabled: true, async sendConfirmation() { return { accepted: ['Visitor@example.test'] }; } };
  const send = t.mock.method(email, 'sendConfirmation', async (mail) => {
    assert.equal(committed, true);
    assert.equal(mail.to, 'visitor@example.test');
    if (failMail) throw new Error('SMTP unavailable');
    return { accepted: [mail.to] };
  });
  const input = { ticketId: String(ticket._id), requestKey: randomUUID(), formToken: registrationFormToken(fields), responses };
  return { eventWrite, ticketWrite, create, send, email, input, session, isCommitted: () => committed };
}

test('reservation uses both reconciled counters, snapshots answers, and sends only after commit', async (t) => {
  const mocks = fixture(t);
  const result = await registerParticipant('workshop', mocks.input, mocks.email);
  assert.equal(result.created, true);
  assert.equal(result.receipt.confirmationStatus, 'sent');
  assert.equal(result.receipt.participantEmail, undefined);
  for (const write of [mocks.eventWrite, mocks.ticketWrite]) {
    const [, update, options] = write.mock.calls[0].arguments;
    assert.deepEqual(update, { $set: { registrationCount: 3 }, $inc: { __v: 1 } });
    assert.equal(options.session, mocks.session);
  }
  const [[entry], options] = mocks.create.mock.calls[0].arguments;
  assert.equal(options.session, mocks.session);
  assert.equal(entry.fieldSnapshot[0].label, 'Name');
  assert.equal(entry.responses.get('people'), 3.5);
  const retry = await registerParticipant('workshop', mocks.input, mocks.email);
  assert.equal(retry.created, false);
  assert.deepEqual(retry.receipt, result.receipt);
  assert.equal(mocks.create.mock.callCount(), 1);
  assert.equal(mocks.send.mock.callCount(), 1);
});

test('failed ticket reservation aborts before registration and email', async (t) => {
  const mocks = fixture(t, { failTicket: true });
  await assert.rejects(registerParticipant('workshop', mocks.input, mocks.email), { status: 409 });
  assert.equal(mocks.isCommitted(), false);
  assert.equal(mocks.create.mock.callCount(), 0);
  assert.equal(mocks.send.mock.callCount(), 0);
});

test('SMTP failure preserves the committed registration and reports failed email', async (t) => {
  const mocks = fixture(t, { failMail: true });
  const result = await registerParticipant('workshop', mocks.input, mocks.email);
  assert.equal(mocks.isCommitted(), true);
  assert.equal(result.created, true);
  assert.equal(result.receipt.confirmationStatus, 'failed');
});
