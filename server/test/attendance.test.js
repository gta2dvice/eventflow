import assert from 'node:assert/strict';
import test from 'node:test';
import { checkWindow, certificateGate } from '../src/controllers/attendance.js';
import { newTicket, scanCredential } from '../src/services/ticketCredentials.js';
import { Event } from '../src/models/Event.js';
import { Registration } from '../src/models/Registration.js';

const at = seconds => new Date(seconds * 1000);
const event = { attendanceEnabled:true, certificatesEnabled:true, startsAt:at(10), endsAt:at(20), publishingStatus:'published' };

test('ticket links and QR credentials are distinct, opaque and unique', () => {
  const first = newTicket(), second = newTicket();
  for (const value of Object.values(first)) assert.match(value,/^[0-9a-f]{64}$/);
  assert.equal(first.scanKey,scanCredential(first.ticketToken));
  assert.equal(new Set([...Object.values(first),...Object.values(second)]).size,4);
  for (const field of ['scanKey','ticketToken']) assert.equal(Registration.schema.path(field).options.select,false);
});

test('admission respects the half-open window, overrides, cancellation and opt-in', () => {
  checkWindow(event,at(10));
  for (const time of [9,20,21]) assert.throws(() => checkWindow(event,at(time)),/closed/);
  checkWindow({...event,checkInStartsAt:at(5),checkInEndsAt:at(12)},at(6));
  assert.throws(() => checkWindow({...event,attendanceEnabled:false},at(15)),/disabled/);
  assert.throws(() => checkWindow({...event,publishingStatus:'cancelled'},at(15)),/Cancelled/);
  assert.equal(new Event().attendanceEnabled,false);
});

test('certification requires opt-in and the end instant, and rejects cancelled events', () => {
  certificateGate(event,at(20));
  for (const [changes,time] of [[{},19],[{certificatesEnabled:false},21],[{publishingStatus:'cancelled'},21]])
    assert.throws(() => certificateGate({...event,...changes},at(time)));
  assert.equal(new Event().certificatesEnabled,false);
  assert.equal(new Event().publicCertificateNames,false);
});
