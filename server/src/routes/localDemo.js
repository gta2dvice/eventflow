import express from 'express';
import mongoose from 'mongoose';
import { randomUUID } from 'node:crypto';
import { buildDemoData } from '../../scripts/seed-demo.js';
import { Event } from '../models/Event.js';
import { TicketCategory } from '../models/TicketCategory.js';
import { Registration } from '../models/Registration.js';
import { Organization } from '../models/Organization.js';
import { capacityView, loadInventory, registrationState } from '../services/eventCapacity.js';
import { registrationFormToken } from '../services/eventPublishing.js';
import { saveRegistration } from '../services/participantRegistration.js';
import { checkWindow, issueCertificates, revokeCertificate } from '../controllers/attendance.js';
import { ApiError, send } from '../utils/http.js';

const events = [
  ['TechNova Summit', 21], ['CodeSprint Hackathon', 14], ['AI & ML Bootcamp', 7],
  ['Full-Stack Development Workshop', -2], ['Developer Networking Meetup', 0]
];
const guests = ['Anika Rao', 'Dev Shah', 'Meera Kapoor', 'Arjun Bose', 'Nisha Iyer', 'Ravi Sen', 'Tara Singh', 'Ishaan Das'];
const themes = [
  ['Scaling reliable services', 'Distributed systems and practical engineering leadership.'],
  ['Build for your campus', 'A team hackathon for student developers and designers.'],
  ['Evaluating real-world models', 'Hands-on machine learning labs and model evaluation.'],
  ['From API to accessible UI', 'Build, test and ship a full-stack application.'],
  ['Developer introductions', 'Meet local developers and share current projects.']
];
const hour = 3600000;
const marked = { demoGenerated: true };
export const demoRouter = express.Router();
demoRouter.use(async (req, res, next) => {
  if (mongoose.connection.name !== 'eventflow_demo' || !await Organization.exists({
    _id: req.organization._id, email: 'recording@eventflow.example', ...marked
  })) throw new ApiError(403, 'Use the designated local demo account.');
  next();
});
async function lockWorkspace(organization, session) {
  const result = await Organization.updateOne({ _id: organization, ...marked }, { $inc: { __v: 1 } }, { session });
  if (result.matchedCount !== 1) throw new ApiError(403, 'Use the designated local demo account.');
}

async function seed(organization, session) {
  await lockWorkspace(organization, session);
  for (const [index, [name, days]] of events.entries()) {
    const slug = 'recording-' + name.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    if (await Event.exists({ slug, organization, ...marked }).session(session)) continue;
    const { event, tickets, participants } = buildDemoData();
    const start = Date.now() + days * 24 * hour - hour;
    const id = new mongoose.Types.ObjectId();
    const count = index === 1 ? 0 : 8;
    Object.assign(event, { _id: id, slug, organization, name, ...marked, registrationCount: count,
      eventDate: new Date(start), startsAt: new Date(start), endsAt: new Date(start + 6 * hour),
      registrationStartsAt: new Date(start - 45 * 24 * hour), registrationEndsAt: new Date(start + 5 * hour),
      checkInStartsAt: new Date(start), checkInEndsAt: new Date(start + 6 * hour),
      publishingStatus: index === 1 ? 'draft' : 'published', maxCapacity: 150 });
    const [topic, description] = themes[index];
    event.description = description;
    event.landingPage = structuredClone({ ...event.landingPage, heading: name, description });
    for (const section of event.landingPage.sections) {
      if (section.type === 'about') section.content = { body: description };
      if (section.type === 'schedule') section.content = { items: [{ time: '10:00', title: topic, description }, { time: '11:00', title: 'Community Q&A', description: 'Questions and group discussion.' }] };
      if (section.type === 'speakers') section.content = { items: [{ name: guests[index], role: 'Guest facilitator', bio: 'Hosts the session on ' + topic.toLowerCase() + '.' }] };
    }
    await Event.create([event], { session });
    const rows = tickets.map((t, i) => ({ ...t, ...marked, _id: new mongoose.Types.ObjectId(), event: id,
      capacity: 60, registrationCount: Array.from({ length: count }, (_, n) => n % 3).filter(n => n === i).length }));
    await TicketCategory.insertMany(rows, { session });
    const people = participants.slice(0, count).map((p, i) => ({ ...p, ...marked, _id: new mongoose.Types.ObjectId(),
      participantName: guests[i], event: id, ticketCategory: rows[i % 3]._id, registrationId: 'EF-' + randomUUID(),
      checkedInAt: days <= 0 && i < 3 ? new Date(start + i * 60000) : undefined,
      checkedInBy: days <= 0 && i < 3 ? organization : undefined,
      registrationStatus: days < 0 && i === 4 ? 'cancelled' : 'confirmed',
      registeredAt: new Date(Math.min(start, Date.now()) - (i + 1) * hour),
      responses: { ...p.responses, name: guests[i], arrival: new Date(start).toISOString().slice(0,10) } }));
    if (people.length) await Registration.insertMany(people, { session });
    if (days < 0) {
      for (const row of people.slice(1, 3)) await issueCertificates(event, session, row.registrationId, 'TechNova Studio');
      const revoked = await Registration.findById(people[2]._id).session(session);
      await revokeCertificate(event, revoked.certificate.id, 'Demonstration withdrawal', session);
    }
  }
}
demoRouter.post('/seed', async (req, res) => {
  await mongoose.connection.transaction(session => seed(req.organization._id, session));
  return send(res, { message: 'Five demo events are ready.' });
});
demoRouter.post('/reset', async (req, res) => {
  if (req.body?.confirm !== true) throw new ApiError(400, 'Confirm the reset.');
  await mongoose.connection.transaction(async session => {
    const owned = { organization: req.organization._id, ...marked };
    await lockWorkspace(req.organization._id, session);
    const ids = await Event.find(owned).distinct('_id').session(session);
    const scope = { event: { $in: ids } };
    for (const model of [Registration, TicketCategory]) {
      if (await model.exists({ ...scope, demoGenerated: { $ne: true } }).session(session))
        throw new ApiError(409, 'A seeded event contains manually created records. Reset was cancelled to preserve them.');
      await model.deleteMany({ ...scope, ...marked }, { session });
    }
    await Event.deleteMany(owned, { session });
  });
  return send(res, { message: 'Generated workspace records cleared.' });
});
async function generateParticipants(event, organization, requested, session) {
  const current = await Event.findOne({ _id: event._id, organization, ...marked }).session(session);
  if (!current) throw new ApiError(404, 'Choose a seeded demo event.');
  const inventory = (await loadInventory([current], session)).get(current.id);
  const capacity = capacityView(current, inventory);
  const state = registrationState(current, capacity);
  if (state === 'sold-out') return 0;
  if (state !== 'open') throw new ApiError(409, 'Open registration for this event before generating participants.');
  const limit = Math.min(requested, capacity.remaining);
  let count = 0;
  for (let i = 0; i < limit; i++) {
    const ticket = capacity.tickets.find(ticket => ticket.available > 0);
    const responses = Object.fromEntries(current.registrationFields.map(f => [f.fieldId, ({
      number: '2', phone: '+12025550142', email: randomUUID() + '@example.com', date: new Date().toISOString().slice(0,10),
      checkbox: f.options.slice(0,1), radio: f.options[0], dropdown: f.options[0], 'long-text': 'Learn from other developers.'
    })[f.type] ?? ('Demo Visitor ' + randomUUID().slice(0,6))]));
    await saveRegistration(current.slug, { ticketId: String(ticket.id), formToken: registrationFormToken(current.registrationFields),
      requestKey: randomUUID(), responses }, false, session, true);
    ticket.available--;
    count++;
  }
  return count;
}

demoRouter.post('/events/:id/:action', async (req, res) => {
  if (!mongoose.isObjectIdOrHexString(req.params.id)) throw new ApiError(404, 'Unknown event.');
  if (req.params.action === 'certificates') {
    const scope = { organization: req.organization._id, ...marked };
    if (!await Event.exists({ _id: req.params.id, ...scope })) throw new ApiError(404, 'Choose a seeded demo event.');
    const workshop = await mongoose.connection.transaction(async session => {
      await seed(req.organization._id, session);
      return Event.findOne({ slug: 'recording-full-stack-development-workshop', ...scope }).session(session);
    });
    return send(res, { path: '/events/' + workshop.id + '/attendance' });
  }
  const event = await Event.findOne({ _id: req.params.id, organization: req.organization._id, ...marked });
  if (!event) throw new ApiError(404, 'Choose a seeded demo event.');
  if (req.params.action === 'ticket') {
    checkWindow(event, new Date());
    const filter = { event: event._id, ...marked, registrationStatus: 'confirmed', checkedInAt: null };
    let person = await Registration.findOne(filter).select('+ticketToken');
    if (!person) {
      await mongoose.connection.transaction(session => generateParticipants(event, req.organization._id, 1, session));
      person = await Registration.findOne(filter).select('+ticketToken');
    }
    if (!person) throw new ApiError(409, 'No unchecked demo tickets are available and the event is at capacity.');
    return send(res, { path: '/ticket/' + person.ticketToken });
  }
  if (req.params.action !== 'participants' || ![10,20,50].includes(req.body?.count)) throw new ApiError(400, 'Choose 10, 20 or 50 participants.');
  const created = await mongoose.connection.transaction(session => generateParticipants(event, req.organization._id, req.body.count, session));
  return send(res, { message: 'Generated ' + created + ' participants.' });
});
