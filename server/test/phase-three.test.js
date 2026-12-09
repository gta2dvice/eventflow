import assert from 'node:assert/strict';
import test from 'node:test';
import { Types } from 'mongoose';
import { publishingController } from '../src/controllers/publishing.js';
import { ticketsController } from '../src/controllers/tickets.js';
import { Event } from '../src/models/Event.js';
import { Registration } from '../src/models/Registration.js';
import { TicketCategory } from '../src/models/TicketCategory.js';
import { capacityView, loadInventory, registrationState } from '../src/services/eventCapacity.js';
import { publishingChecklist } from '../src/services/eventPublishing.js';
import { registrationSettingsInput, ticketInput } from '../src/utils/publishingValidation.js';

const opening = new Date('2035-01-01T10:00:00Z');
const closing = new Date('2035-01-01T12:00:00Z');
const response = { status() { return this; }, json(value) { return value.data; } };

function readyEvent() {
  return new Event({
    organization: new Types.ObjectId(), slug: 'phase-three', name: 'Example workshop', category: 'Workshops',
    description: 'A public workshop.', mode: 'online', venue: 'https://private.example.test/meeting',
    organizer: { name: 'Private owner' }, contact: { email: 'private@example.test' },
    eventDate: closing, startsAt: closing, endsAt: new Date('2035-01-01T14:00:00Z'),
    registrationStartsAt: opening, registrationEndsAt: closing, maxCapacity: 8,
    banner: { url: 'https://cdn.example.test/banner', publicId: 'private-media-id' },
    landingPage: { revision: 2, heading: 'Welcome', sections: [{ sectionId: 'about', type: 'about', heading: 'About', content: { body: 'Public text.' } }] },
    registrationFormRevision: 4,
    registrationFields: [{ fieldId: 'email', label: 'Email', type: 'email', participantProperty: 'email', options: [], required: true }],
  });
}

function ticket(event, input = {}) {
  return new TicketCategory({ event: event._id, name: 'General', capacity: 8, ...input });
}

function mockInventory(t, tickets, counts = []) {
  const find = t.mock.method(TicketCategory, 'find', () => ({ select() { return this; }, sort() { return this; }, async lean() { return tickets.map((item) => item.toObject()); } }));
  const aggregate = t.mock.method(Registration, 'aggregate', async () => counts);
  return { find, aggregate };
}

test('ticket and window input validates counts, normalized names, payload boundaries, and dates', async () => {
  assert.deepEqual(ticketInput.parse({ name: ' General ', capacity: 5 }), { name: 'General', capacity: 5, description: '' });
  for (const capacity of [0, -1, 1.5, '5', Number.MAX_SAFE_INTEGER + 1]) {
    assert.equal(ticketInput.safeParse({ name: 'VIP', capacity }).success, false);
  }
  assert.equal(ticketInput.safeParse({ name: 'VIP', capacity: 5, registrationCount: 0 }).success, false);
  const valid = { maxCapacity: 10, registrationStartsAt: opening.toISOString(), registrationEndsAt: closing.toISOString() };
  assert.equal(registrationSettingsInput.safeParse(valid).success, true);
  assert.equal(registrationSettingsInput.safeParse({ ...valid, registrationEndsAt: valid.registrationStartsAt }).success, false);
  assert.equal(registrationSettingsInput.safeParse({ ...valid, registrationStartsAt: 'tomorrow' }).success, false);
  await assert.rejects(ticket(readyEvent(), { capacity: 1, registrationCount: 2 }).validate(), { name: 'ValidationError' });
});

test('remaining seats use the event ceiling, active tickets, counters and existing registrations', async (t) => {
  const event = readyEvent();
  event.registrationCount = 4;
  const general = ticket(event, { capacity: 7, registrationCount: 1 });
  const inactive = ticket(event, { name: 'Student', capacity: 20, active: false });
  const vip = ticket(event, { name: 'VIP', capacity: 1 });
  const { aggregate } = mockInventory(t, [general, inactive, vip], [
    { _id: { event: event._id, ticket: general._id }, count: 2 },
  ]);
  const inventory = (await loadInventory([event])).get(event.id);
  const capacity = capacityView(event, inventory);
  assert.equal(capacity.registered, 4);
  assert.equal(capacity.remaining, 4, 'category capacity cannot exceed the event limit');
  assert.deepEqual(capacity.tickets.map(({ registered, remaining, available }) => [registered, remaining, available]), [[2, 5, 4], [0, 20, 0], [0, 1, 1]]);
  assert.equal(capacityView(event, { registered: 0, tickets: [inactive, vip] }).remaining, 1);
  assert.deepEqual(aggregate.mock.calls[0].arguments[0][0], { $match: { event: { $in: [event._id] } } });
});

test('availability respects manual controls and the exact registration window boundaries', () => {
  const event = readyEvent();
  event.publishingStatus = 'published';
  event.registrationStatus = 'open';
  assert.equal(registrationState(event, { remaining: 4 }, new Date(opening.getTime() - 1)), 'upcoming');
  assert.equal(registrationState(event, { remaining: 4 }, opening), 'open');
  assert.equal(registrationState(event, { remaining: 0 }, opening), 'sold-out');
  assert.equal(registrationState(event, { remaining: 4 }, closing), 'closed');
  event.registrationStatus = 'closed';
  assert.equal(registrationState(event, { remaining: 4 }, opening), 'closed');
  event.publishingStatus = 'cancelled';
  event.registrationStatus = 'open';
  assert.equal(registrationState(event, { remaining: 4 }, opening), 'closed');
});

test('capacity updates and deletion reject legacy tickets with registrations even when counters are zero', async (t) => {
  const event = readyEvent();
  const general = ticket(event);
  t.mock.method(Event, 'findOne', async () => event);
  const find = t.mock.method(TicketCategory, 'findOne', async () => general);
  mockInventory(t, [general], [{ _id: { event: event._id, ticket: general._id }, count: 3 }]);
  const request = { organization: { _id: event.organization }, params: { eventId: event.id, ticketId: general.id } };
  await assert.rejects(ticketsController.update({ ...request, body: { name: 'General', capacity: 2 } }, response), { status: 409 });
  await assert.rejects(ticketsController.remove(request, response), { status: 409 });
  await assert.rejects(ticketsController.settings({ ...request, body: {
    maxCapacity: 2, registrationStartsAt: opening.toISOString(), registrationEndsAt: closing.toISOString(),
  } }, response), { status: 409 });
  await assert.rejects(ticketsController.settings({ ...request, body: {
    maxCapacity: 3, registrationStartsAt: opening.toISOString(), registrationEndsAt: new Date('2035-01-02').toISOString(),
  } }, response), { status: 400 });
  assert.deepEqual(find.mock.calls[0].arguments[0], { _id: general.id, event: event._id });
});

test('publishing needs all five checklist items and supports separate publication and registration states', async (t) => {
  const event = readyEvent();
  const general = ticket(event);
  const capacity = capacityView(event, { registered: 0, tickets: [general] });
  assert.deepEqual(publishingChecklist(event, capacity), { details: true, landing: true, form: true, tickets: true, settings: true });
  const missing = new Event({ organization: event.organization });
  assert.deepEqual(publishingChecklist(missing, { tickets: [], registered: 0 }), { details: false, landing: false, form: false, tickets: false, settings: false });

  t.mock.method(Event, 'findOne', async () => event);
  t.mock.method(event, 'save', async () => { await event.validate(); });
  const inventory = mockInventory(t, []);
  const request = { params: { eventId: event.id }, organization: { _id: event.organization } };
  const update = (action) => publishingController.update({ ...request, body: { action } }, response);
  await assert.rejects(update('publish'), { status: 409 });
  inventory.find.mock.mockImplementation(() => ({ select() { return this; }, sort() { return this; }, async lean() { return [general.toObject()]; } }));
  assert.equal((await update('publish')).event.publishingStatus, 'published');
  assert.equal((await update('open-registration')).registrationState, 'upcoming');
  assert.equal((await update('close-registration')).event.publishingStatus, 'published');
  assert.equal((await update('unpublish')).event.publishingStatus, 'unpublished');
  await assert.rejects(update('open-registration'), { status: 409 });
});

test('every private ticket and publishing operation resolves the owning event first', async (t) => {
  const actor = new Types.ObjectId();
  const eventId = String(new Types.ObjectId());
  const find = t.mock.method(Event, 'findOne', async () => null);
  const request = { organization: { _id: actor }, params: { eventId } };
  for (const handler of [...Object.values(ticketsController), publishingController.current, publishingController.update]) {
    await assert.rejects(handler(request, response), { status: 404 });
  }
  for (const call of find.mock.calls) assert.deepEqual(call.arguments[0], { _id: eventId, organization: actor });
});

test('public retrieval filters publication state and only serializes approved event content', async (t) => {
  const event = readyEvent().toObject();
  event.landingPage.sections[0].content.privateNotes = 'owner-only notes';
  event.landingPage.sections.push({ sectionId: 'venue', type: 'venue', heading: 'Venue', content: { mapUrl: 'javascript:alert(1)' } });
  let storedStatus = 'draft';
  const find = t.mock.method(Event, 'findOne', (filter) => ({
    select() { return this; }, async lean() { return filter.publishingStatus === storedStatus ? { ...event, publishingStatus: storedStatus } : null; },
  }));
  mockInventory(t, [ticket(event), ticket(event, { name: 'Hidden', active: false })]);
  const request = { params: { slug: event.slug } };
  for (storedStatus of ['draft', 'unpublished', 'cancelled']) await assert.rejects(publishingController.publicEvent(request, response), { status: 404 });
  storedStatus = 'published';
  const output = await publishingController.publicEvent(request, response);
  const serialized = JSON.stringify(output);
  for (const forbidden of ['organization', 'private.example.test', 'private@example.test', 'private-media-id', 'owner-only', 'revision', 'Revision', 'participantProperty', 'Hidden', 'javascript:', 'registrationCount']) {
    assert.equal(serialized.includes(forbidden), false, forbidden);
  }
  assert.equal(output.event.bannerUrl, 'https://cdn.example.test/banner');
  assert.equal(output.tickets[0].remaining, 8);
  assert.equal(output.fields[0].label, 'Email');
  assert.deepEqual(output.configuration.sections.map(({ content }) => content.body ?? content.mapUrl), ['Public text.', '']);
  for (const call of find.mock.calls) assert.deepEqual(call.arguments[0], { slug: event.slug, publishingStatus: 'published' });
  await assert.rejects(publishingController.publicEvent({ params: { slug: 'bad_slug' } }, response), { status: 404 });
});
