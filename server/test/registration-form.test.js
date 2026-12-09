import assert from 'node:assert/strict';
import test from 'node:test';
import { Types } from 'mongoose';
import { choiceFieldTypes, registrationFieldTypes } from '../../shared/registrationForm.mjs';
import { registrationFormController as controller } from '../src/controllers/registrationForm.js';
import { Event } from '../src/models/Event.js';
import { registrationFormInput } from '../src/utils/registrationFormValidation.js';

function question(type, overrides = {}) {
  return { fieldId: type, label: ` ${type} `, type, required: true, options: choiceFieldTypes.includes(type) ? [' One ', 'Two'] : [], ...overrides };
}

test('registration form accepts each field type and rejects ambiguous field or option data', () => {
  const valid = { revision: 0, fields: registrationFieldTypes.map((type) => question(type)) };
  const parsed = registrationFormInput.parse(valid);
  assert.deepEqual(parsed.fields.map(({ type }) => type), registrationFieldTypes);
  assert.equal(parsed.fields[0].label, 'short-text');
  assert.deepEqual(parsed.fields.find(({ type }) => type === 'radio').options, ['One', 'Two']);
  for (const fields of [
    [question('radio', { options: ['one'] })],
    [question('checkbox', { options: ['one', ' ONE '] })],
    [question('date', { options: ['one'] })],
    [question('short-text', { label: ' ' })],
    [question('email'), question('email')],
    [question('number', { participantProperty: 'name' })],
    [question('email', { participantProperty: 'email' }), question('email', { fieldId: 'other', participantProperty: 'email' })],
    [question('phone', { fieldId: 'constructor' })],
  ]) assert.equal(registrationFormInput.safeParse({ revision: 0, fields }).success, false);
  assert.equal(registrationFormInput.safeParse({ ...valid, organization: 'other' }).success, false);
});

test('form updates preserve stable IDs and order and reject stale or cross-organization writes', async (t) => {
  const startsAt = new Date('2030-01-01');
  const existing = new Event({
    organization: new Types.ObjectId(), name: 'Workshop', slug: 'workshop', mode: 'online',
    eventDate: startsAt, startsAt, endsAt: new Date('2030-01-02'),
  }).toObject();
  const event = Event.hydrate(existing);
  let stored;
  const save = t.mock.method(event, 'save', async () => {
    await event.validate();
    stored = event.toObject();
  });
  const find = t.mock.method(Event, 'findOne', async () => null);
  const request = {
    organization: { _id: event.organization }, params: { eventId: event.id },
    body: { revision: 0, fields: [question('email'), question('dropdown')] },
  };
  const response = { status() { return this; }, json(value) { return value.data; } };
  await assert.rejects(controller.current(request, response), { status: 404 });
  await assert.rejects(controller.update(request, response), { status: 404 });
  for (const call of find.mock.calls) assert.deepEqual(call.arguments[0], { _id: event.id, organization: event.organization });

  find.mock.mockImplementation(async () => event);
  assert.equal((await controller.current(request, response)).revision, 0);
  assert.equal((await controller.update(request, response)).revision, 1);
  find.mock.mockImplementation(async () => Event.hydrate(stored));
  const reopened = await controller.current(request, response);
  assert.deepEqual(reopened.fields.map(({ fieldId }) => fieldId), ['email', 'dropdown']);
  await assert.rejects(controller.update(request, response), { status: 409 });

  stored.publishingStatus = 'cancelled';
  await assert.rejects(controller.update({ ...request, body: { ...request.body, revision: 1 } }, response), { status: 409 });
  assert.equal(save.mock.callCount(), 1);
});
