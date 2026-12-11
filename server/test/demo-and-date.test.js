import assert from 'node:assert/strict';
import test from 'node:test';
import { eventDateParts, eventInstant } from '../../client/src/utils/eventDateTime.js';
import { localOrigin } from '../../e2e/targets.mjs';
import { buildDemoData } from '../scripts/seed-demo.js';
import { Event } from '../src/models/Event.js';
import { Registration } from '../src/models/Registration.js';
import { TicketCategory } from '../src/models/TicketCategory.js';
import { publishingChecklist } from '../src/services/eventPublishing.js';

test('browser audit accepts only local origins', () => {
  assert.equal(localOrigin('', 'http://localhost:5173'), 'http://localhost:5173');
  assert.equal(localOrigin('http://[::1]:9000/'), 'http://[::1]:9000');
  for (const url of ['https://example.test', 'https://localhost.example.test', 'ftp://localhost', 'http://localhost/login', 'http://user@localhost']) {
    assert.throws(() => localOrigin(url), /loopback HTTP/);
  }
});

test('split event inputs reject incomplete dates and DST gaps while preserving unchanged saved instants', () => {
  const previousTimeZone = process.env.TZ;
  process.env.TZ = 'America/New_York';
  try {
    const original = '2027-11-07T06:30:45.123Z';
    assert.deepEqual(eventDateParts(original, '09:00'), { date: '2027-11-07', time: '01:30' });
    assert.deepEqual(eventDateParts(undefined, '09:00'), { date: '', time: '09:00' });
    assert.equal(eventInstant('2027-11-07', '01:30', original), original);
    assert.equal(eventInstant('2027-11-07', '10:00'), '2027-11-07T15:00:00.000Z');
    assert.equal(eventInstant('2027-03-14', '02:30'), null);
    assert.equal(eventInstant('2027-02-30', '09:00'), null);
    assert.equal(eventInstant('2027-11-07', ''), null);
  } finally {
    if (previousTimeZone === undefined) delete process.env.TZ;
    else process.env.TZ = previousTimeZone;
  }
});

test('TechNova fixtures validate, use stable identifiers and reconcile all twenty registrations', async () => {
  const { event, tickets, participants } = buildDemoData(Date.parse('2027-10-01T00:00:00Z'));
  assert.equal(participants.length, 20);
  const docs = [new Event(event), ...tickets.map((ticket) => new TicketCategory(ticket)), ...participants.map((row) => new Registration(row))];
  await Promise.all(docs.map((doc) => doc.validate()));
  assert.ok(Object.values(publishingChecklist(docs[0], { tickets: tickets.map((item) => ({ ...item, active: true })), registered: 20 })).every(Boolean));
  assert.equal(new Set(participants.map(({ registrationId }) => registrationId)).size, 20);
  assert.equal(event.registrationCount, participants.length);
  for (const ticket of tickets) {
    assert.equal(ticket.registrationCount, participants.filter((row) => row.ticketCategory.equals(ticket._id)).length);
  }
  assert.deepEqual(participants.map(({ _id }) => String(_id)), buildDemoData().participants.map(({ _id }) => String(_id)));
  assert.ok(participants.every(({ participantEmail, fieldSnapshot, confirmationStatus }) =>
    participantEmail.endsWith('@eventflow.example') && fieldSnapshot.length === 9 && confirmationStatus === 'not-requested'));
});
