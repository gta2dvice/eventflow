import assert from 'node:assert/strict';
import test from 'node:test';
import { Types } from 'mongoose';
import { eventController } from '../src/controllers/events.js';
import { Event } from '../src/models/Event.js';
import { eventFields, eventInput, eventListInput, eventSlug } from '../src/utils/eventValidation.js';

const valid = {
  name: 'Café workshop', category: 'Technology', description: 'A hands-on event',
  startsAt: '2027-01-01T09:00:00+05:30', endsAt: '2027-01-01T11:00:00+05:30',
  timeZone: 'Asia/Kolkata', mode: 'offline', venue: 'Main auditorium',
  organizerName: 'Test team', contactEmail: 'Team@example.test',
};

test('event data validates chronology, location, and write ownership boundaries', async () => {
  const normalized = eventFields(eventInput.parse(valid));
  assert.equal(normalized.startsAt.toISOString(), '2027-01-01T03:30:00.000Z');
  assert.equal(normalized.eventDate, normalized.startsAt);
  assert.equal(normalized.contact.email, 'team@example.test');
  assert.equal(eventInput.safeParse({ ...valid, endsAt: valid.startsAt }).success, false);
  assert.equal(eventInput.safeParse({ ...valid, venue: '' }).success, false);
  assert.equal(eventInput.safeParse({ ...valid, mode: 'online', venue: 'http://example.test' }).success, false);
  assert.equal(eventInput.safeParse({ ...valid, organization: new Types.ObjectId().toString() }).success, false);
  assert.equal(eventInput.safeParse({ ...valid, publishingStatus: 'published' }).success, false);
  assert.equal(eventListInput.safeParse({ organization: new Types.ObjectId().toString() }).success, false);
  const id = new Types.ObjectId();
  const event = new Event({ ...normalized, organization: id, slug: eventSlug(valid.name, id) });
  await event.validate();
  assert.equal(event.slug, 'cafe-workshop-' + id);
  assert.equal(event.publishingStatus, 'draft');
});

test('reading, editing, and cancelling an unknown event all constrain lookups to the authenticated organization', async (t) => {
  const actor = new Types.ObjectId();
  const otherEvent = new Types.ObjectId().toString();
  const controller = eventController({});
  const request = { params: { eventId: otherEvent }, organization: { _id: actor }, body: valid };
  const read = t.mock.method(Event, 'findOne', async () => null);
  const write = t.mock.method(Event, 'findOneAndUpdate', async () => null);
  await assert.rejects(controller.current(request), { status: 404 });
  await assert.rejects(controller.update(request), { status: 404 });
  await assert.rejects(controller.cancel(request), { status: 404 });
  assert.deepEqual(read.mock.calls.map(({ arguments: [filter] }) => filter), Array.from({ length: 3 }, () => ({
    organization: actor, _id: otherEvent,
  })));
  assert.deepEqual(write.mock.calls[0].arguments[0], {
    organization: actor, _id: otherEvent, publishingStatus: { $ne: 'cancelled' },
  });
  assert.equal(write.mock.calls[0].arguments[1].$set.registrationStatus, 'closed');
});
