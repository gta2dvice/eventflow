import assert from 'node:assert/strict';
import test from 'node:test';
import { loadConfig } from '../src/config/env.js';
import { protectWrites } from '../src/middleware/csrf.js';
import { Event } from '../src/models/Event.js';
import { Organization } from '../src/models/Organization.js';
import { Registration } from '../src/models/Registration.js';
import { validate, signUpInput, loginInput } from '../src/utils/validation.js';

const secret = 'test-only-secret-for-validation-0123456789';
const baseEnv = { MONGODB_URI: 'mongodb://127.0.0.1/eventflow_test', JWT_SECRET: secret };

test('configuration requires MongoDB and strong secret, and production requires HTTPS', () => {
  assert.throws(() => loadConfig({}), /MONGODB_URI/);
  assert.throws(() => loadConfig({ ...baseEnv, JWT_SECRET: 'weak' }), /JWT_SECRET/);
  assert.throws(() => loadConfig({ ...baseEnv, COOKIE_SAME_SITE: 'none' }), /COOKIE_SAME_SITE/);
  assert.throws(() => loadConfig({ ...baseEnv, NODE_ENV: 'production' }), /CLIENT_URL/);
  assert.equal(loadConfig({ ...baseEnv, CLIENT_URL: 'http://localhost:5173/' }).clientOrigin, 'http://localhost:5173');
  const production = loadConfig({ ...baseEnv, NODE_ENV: 'production', CLIENT_URL: 'https://app.example.test' });
  assert.equal(production.production, true);
});

test('CSRF middleware checks both the exact origin and a custom header on writes', () => {
  const origin = 'https://app.example.test';
  const check = protectWrites(origin);
  const call = (method, headers) => {
    let failure;
    check({ method, get: (header) => headers[header] }, {}, (error) => { failure = error; });
    return failure;
  };
  assert.equal(call('GET', {}), undefined);
  assert.equal(call('POST', { Origin: origin, 'X-EventFlow-Request': '1' }), undefined);
  assert.equal(call('PATCH', { Origin: origin }).status, 403);
  assert.equal(call('POST', { Origin: origin + '.evil.test', 'X-EventFlow-Request': '1' }).status, 403);
  assert.equal(call('POST', { 'X-EventFlow-Request': '1' }).status, 403);
});

test('signup normalizes identity and rejects injected fields or passwords beyond bcrypt’s limit', () => {
  const input = { name: ' Example Team ', email: ' TEAM@example.test ', phone: '+91 98765 43210', password: 'an-example-password' };
  assert.equal(validate(signUpInput, input).email, 'team@example.test');
  assert.equal(validate(signUpInput, input).name, 'Example Team');
  assert.throws(() => validate(signUpInput, { ...input, role: 'platform-admin' }), { status: 400 });
  assert.throws(() => validate(signUpInput, { ...input, phone: '-------' }), { status: 400 });
  assert.throws(() => validate(signUpInput, { ...input, password: '🦉'.repeat(19) }), { status: 400 });
  assert.throws(() => validate(loginInput, { email: { $ne: null }, password: 'password' }, { generic: true }), { status: 401, message: 'Email or password is incorrect.' });
});

test('organization serialization drops the password hash', () => {
  const organization = new Organization({ name: 'Test', email: 'team@example.test', phone: '+919876543210', passwordHash: 'hash' });
  assert.equal(organization.schema.path('passwordHash').options.select, false);
  assert.equal(organization.toJSON().passwordHash, undefined);
});

test('event and registration schemas validate dates, counts and stable field identifiers', async () => {
  const event = new Event({
    organization: new Organization()._id, name: 'Test', slug: 'test-event', mode: 'online',
    eventDate: new Date(), startsAt: new Date('2030-01-02'), endsAt: new Date('2030-01-01'),
    maxCapacity: 1, registrationCount: 2,
    registrationFields: [
      { fieldId: 'participant-name', label: 'Name', type: 'short-text' },
      { fieldId: 'participant-name', label: 'Full name', type: 'short-text' },
    ],
  });
  await assert.rejects(event.validate(), (error) => Boolean(error.errors.endsAt && error.errors.maxCapacity && error.errors.registrationFields));
  const registration = new Registration({
    event: event._id, ticketCategory: new Organization()._id, registrationId: 'EF-TEST',
    responses: { 'stable-id': 'Test answer' }, fieldSnapshot: [{ fieldId: 'stable-id', label: 'Question', type: 'short-text' }],
  });
  await registration.validate();
  assert.equal(registration.responses.get('stable-id'), 'Test answer');
});
