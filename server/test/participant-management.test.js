import assert from 'node:assert/strict';
import { Writable } from 'node:stream';
import test from 'node:test';
import { Types } from 'mongoose';
import { eventParticipantsController } from '../src/controllers/eventParticipants.js';
import { Event } from '../src/models/Event.js';
import { Registration } from '../src/models/Registration.js';
import { TicketCategory } from '../src/models/TicketCategory.js';
import { analyticsView, historicalAnswers, listParticipants } from '../src/services/eventParticipants.js';
import { csvHeader, csvRow, participantCsvRow } from '../src/services/participantCsv.js';
import { participantListInput, participantMatch } from '../src/utils/participantFilters.js';

const eventId = new Types.ObjectId();
const ticketId = new Types.ObjectId();
const date = new Date('2026-04-30T18:00:00Z');

test('participant search is literal across the four contact and reference fields', () => {
  const query = participantMatch(eventId, participantListInput.parse({ q: ' A+B.*(Test) ' }));
  assert.equal(query.event, eventId);
  assert.deepEqual(query.$or.map((clause) => Object.keys(clause)[0]), ['participantName', 'participantEmail', 'participantPhone', 'registrationId']);
  for (const clause of query.$or) {
    const [pattern] = Object.values(clause);
    assert.ok(pattern.test('prefix a+b.*(test) suffix'));
    assert.equal(pattern.test('Ab-anything'), false);
  }
  assert.equal(participantListInput.safeParse({ q: { $regex: '.*' } }).success, false);
  assert.equal(participantListInput.safeParse({ q: 'a'.repeat(121) }).success, false);
});

test('participant filters validate ticket IDs, calendar dates, and bounded pagination', () => {
  const filters = participantListInput.parse({ ticket: String(ticketId), from: '2026-04-30', to: '2026-04-30', page: '3', limit: '5', sort: 'oldest' });
  const match = participantMatch(eventId, filters);
  assert.deepEqual(match, { event: eventId, ticketCategory: ticketId, registeredAt: {
    $gte: new Date('2026-04-30T00:00:00Z'), $lt: new Date('2026-05-01T00:00:00Z'),
  } });
  assert.equal(filters.page, 3);
  assert.equal(filters.limit, 5);
  for (const bad of [{ ticket: 'id' }, { from: '2026-02-30' }, { from: '2026-05-01', to: '2026-04-30' }, { page: '-1' }, { page: '100001' }, { limit: '101' }]) {
    assert.equal(participantListInput.safeParse(bad).success, false);
  }
});

test('list query counts the same filtered set, sorts stably, and paginates in MongoDB', async (t) => {
  const calls = {};
  const row = { registrationId: 'EF-LIST', ticketCategory: ticketId, participantName: 'Ada', registeredAt: date };
  const find = t.mock.method(Registration, 'find', () => ({
    select(keys) { calls.select = keys; return this; }, sort(keys) { calls.sort = keys; return this; },
    skip(count) { calls.skip = count; return this; }, limit(count) { calls.limit = count; return this; }, async lean() { return [row]; },
  }));
  const count = t.mock.method(Registration, 'countDocuments', async () => 19);
  const tickets = t.mock.method(TicketCategory, 'find', () => ({ select() { return this; }, sort() { return this; },
    async lean() { return [{ _id: ticketId, name: 'General' }]; } }));
  const result = await listParticipants(eventId, participantListInput.parse({ page: '2', limit: '5', sort: 'oldest', q: 'Ada', ticket: String(ticketId) }));
  assert.deepEqual(calls.sort, { registeredAt: 1, _id: 1 });
  assert.equal(calls.skip, 5);
  assert.equal(calls.limit, 5);
  assert.doesNotMatch(calls.select, /answers|responses|requestKey/);
  assert.deepEqual(count.mock.calls[0].arguments[0], find.mock.calls[0].arguments[0]);
  assert.deepEqual(tickets.mock.calls[0].arguments[0], { event: eventId });
  assert.equal(result.total, 19);
  assert.equal(result.participants[0].ticket, 'General');
  assert.equal(result.participants[0].status, 'confirmed');
});

test('participant detail returns saved question labels, nine answer types, and legacy response keys', async (t) => {
  const types = ['short-text', 'long-text', 'email', 'phone', 'number', 'dropdown', 'radio', 'checkbox', 'date'];
  const values = ['Ada', 'a\nb', 'a@example.test', '+1234567', 0, 'General', 'Yes', ['X', 'Y'], '2026-01-01'];
  const responses = new Map(types.map((type, index) => [type, values[index]]));
  responses.set('old-field', 'Earlier answer');
  const row = { registrationId: 'EF-DETAIL', ticketCategory: ticketId, registeredAt: date, participantName: 'Ada',
    fieldSnapshot: [...types.map((type) => ({ fieldId: type, type, label: `Historical ${type}` })), { fieldId: 'blank', label: 'Optional', type: 'short-text' }], responses };
  const organization = new Types.ObjectId();
  t.mock.method(Event, 'findOne', async () => ({ _id: eventId, registrationFields: [{ fieldId: 'short-text', label: 'New heading' }] }));
  const lookup = t.mock.method(Registration, 'findOne', () => ({ select() { return this; }, async lean() { return row; } }));
  t.mock.method(TicketCategory, 'find', () => ({ select() { return this; }, sort() { return this; }, async lean() { return []; } }));
  const res = { status() { return this; }, json(value) { return value.data; } };
  const result = await eventParticipantsController.details({ organization: { _id: organization }, params: { eventId: String(eventId), registrationId: row.registrationId } }, res);
  assert.deepEqual(lookup.mock.calls[0].arguments[0], { event: eventId, registrationId: row.registrationId });
  assert.deepEqual(result.answers.map(({ value }) => value), [...values, null, 'Earlier answer']);
  assert.equal(result.answers[0].label, 'Historical short-text');
  assert.equal(result.confirmationStatus, 'not-recorded');
  assert.equal(result.requestKey, undefined);
  assert.deepEqual(historicalAnswers(row), result.answers);
  assert.equal(responses.size, 10);
});

test('analytics reports real utilization, active ticket availability, recent rows and zero-filled days', () => {
  const event = { maxCapacity: 10, publishingStatus: 'published', registrationStatus: 'open', registrationFields: [{ fieldId: 'name' }],
    registrationStartsAt: new Date('2026-04-01'), registrationEndsAt: new Date('2026-05-01'), endsAt: new Date('2026-05-02') };
  const inactiveId = new Types.ObjectId();
  const tickets = [{ _id: ticketId, name: 'General', capacity: 5 }, { _id: inactiveId, name: 'VIP', capacity: 10, active: false }];
  const data = analyticsView(event, tickets, { total: [{ count: 4 }], byTicket: [{ _id: ticketId, count: 2 }, { _id: inactiveId, count: 1 }],
    trend: [{ _id: '2026-04-30', count: 4 }], recent: [{ registrationId: 'EF-RECENT', ticketCategory: ticketId, registeredAt: date }] }, date);
  assert.deepEqual(data.totals, { registrations: 4, capacity: 10, remaining: 3, utilization: 40 });
  assert.deepEqual(data.byTicket.map(({ count }) => count), [2, 1, 1]);
  assert.equal(data.trend.length, 30);
  assert.deepEqual(data.trend[0], { date: '2026-04-01', count: 0 });
  assert.deepEqual(data.trend.at(-1), { date: '2026-04-30', count: 4 });
  assert.equal(data.recent[0].ticket, 'General');
  assert.equal(data.registrationState, 'open');
  const empty = analyticsView(event, [], { total: [], byTicket: [], trend: [], recent: [] }, date);
  assert.deepEqual(empty.totals, { registrations: 0, capacity: 10, remaining: 0, utilization: 0 });
  assert.ok(empty.trend.every(({ count }) => count === 0));
});

test('CSV preserves Unicode, commas, quotes, newlines, checkbox data and stable IDs', () => {
  assert.equal(csvRow(['Māyā, Anu', 'A "quote"', 'first\nsecond']), '"Māyā, Anu","A ""quote""","first\nsecond"\r\n');
  const columns = [{ _id: 'before', label: 'Old question' }, { _id: 'after', label: 'New question' }, { _id: 'orphan' }];
  assert.match(csvHeader(columns), /"Old question \[before\]","New question \[after\]","orphan"/);
  const line = participantCsvRow({ registrationId: 'EF-CSV', registeredAt: date, ticketCategory: ticketId,
    responses: { before: ['A,B', 'C'], orphan: 'Earlier' } }, columns, [{ _id: ticketId, name: 'General' }]);
  assert.match(line, /"General","2026-04-30T18:00:00\.000Z","confirmed","\[""A,B"",""C""\]","","Earlier"\r\n$/);
});

test('CSV neutralizes formulas in headers, contact values and responses', () => {
  for (const cell of ['=1+1', '+123456789', '-2+3', '@SUM(A1)', '  \t=4', '\ttext', '\rtext', '\uFEFF＝5', '\u200b@x']) {
    assert.equal(csvRow([cell]), `"'${cell}"\r\n`);
  }
  assert.match(csvHeader([{ _id: 'q1', label: '=Formula' }]), /"'=Formula \[q1\]"/);
  assert.equal(csvRow([-2, 'normal + text']), '"-2","normal + text"\r\n');
});

test('CSV export streams the full filtered query and uses the event filename', async (t) => {
  const organization = new Types.ObjectId();
  t.mock.method(Event, 'findOne', async () => ({ _id: eventId, slug: 'techfest' }));
  t.mock.method(TicketCategory, 'find', () => ({ select() { return this; }, sort() { return this; },
    async lean() { return [{ _id: ticketId, name: 'General' }]; } }));
  const aggregate = t.mock.method(Registration, 'aggregate', () => ({ async allowDiskUse() { return [{ _id: 'q1', label: 'Question' }]; } }));
  const cursor = {
    async *[Symbol.asyncIterator]() { yield { registrationId: 'EF-EXPORTED', participantName: 'Ada', ticketCategory: ticketId, registeredAt: date, responses: { q1: '=formula' } }; },
    async close() {},
  };
  const close = t.mock.method(cursor, 'close');
  const find = t.mock.method(Registration, 'find', () => ({ select() { return this; }, sort() { return this; }, lean() { return this; }, cursor() { return cursor; } }));
  let csv = '';
  const res = new Writable({ write(chunk, _encoding, callback) { csv += chunk.toString(); callback(); } });
  res.attachment = (name) => { res.filename = name; };
  res.type = (type) => { res.contentType = type; };
  await eventParticipantsController.exportCsv({ organization: { _id: organization }, params: { eventId: String(eventId) }, query: { q: 'Ada' } }, res);
  assert.equal(res.filename, 'techfest-participants.csv');
  assert.equal(res.contentType, 'text/csv; charset=utf-8');
  assert.ok(csv.startsWith('\uFEFF"Registration ID"'));
  assert.match(csv, /"Question \[q1\]"\r\n"EF-EXPORTED"/);
  assert.match(csv, /"'=formula"\r\n$/);
  assert.equal(close.mock.callCount(), 1);
  const match = find.mock.calls[0].arguments[0];
  assert.equal(match.event, eventId);
  assert.ok(match.$or[0].participantName.test('Ada'));
  assert.deepEqual(aggregate.mock.calls[0].arguments[0][0], { $match: match });
});

test('list, details, analytics and CSV reject foreign events before querying any participants', async (t) => {
  const owner = new Types.ObjectId();
  const findEvent = t.mock.method(Event, 'findOne', async () => null);
  const findRows = t.mock.method(Registration, 'find', () => { throw new Error('Unexpected participant query'); });
  const findDetails = t.mock.method(Registration, 'findOne', () => { throw new Error('Unexpected detail query'); });
  const aggregate = t.mock.method(Registration, 'aggregate', () => { throw new Error('Unexpected aggregate query'); });
  const req = { organization: { _id: owner }, params: { eventId: String(eventId), registrationId: 'EF-DETAIL' }, query: {} };
  for (const handler of Object.values(eventParticipantsController)) await assert.rejects(handler(req, {}), { status: 404 });
  for (const call of findEvent.mock.calls) assert.deepEqual(call.arguments[0], { organization: owner, _id: String(eventId) });
  for (const spy of [findRows, findDetails, aggregate]) assert.equal(spy.mock.callCount(), 0);
});
