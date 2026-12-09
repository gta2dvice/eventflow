import assert from 'node:assert/strict';
import test from 'node:test';
import { Types } from 'mongoose';
import { newLandingEntry, newLandingSection, sectionTypes } from '../../shared/landingPage.mjs';
import { landingPageController } from '../src/controllers/landingPage.js';
import { Event } from '../src/models/Event.js';
import { landingInput, readLandingInput } from '../src/utils/landingValidation.js';

function configuration() {
  return {
    revision: 0, template: 'classic', heading: 'Build something together',
    description: 'A day of workshops', highlights: ['Hands-on sessions'],
    theme: { primaryColor: '#2143ab', font: 'serif', surface: 'dark', heroAlignment: 'center' },
    sections: sectionTypes.map((type) => {
      const section = newLandingSection(type, type);
      if (section.content.items) section.content.items.push(newLandingEntry(type));
      return section;
    }).reverse(),
  };
}

function response() {
  return { status() { return this; }, json(value) { return value.data; } };
}

test('all seven section types serialize in their chosen order and unsafe inputs are rejected', () => {
  const layout = configuration();
  const parsed = landingInput.parse(layout);
  assert.deepEqual(parsed.sections.map(({ type }) => type), [...sectionTypes].reverse());
  assert.equal(parsed.theme.primaryColor, '#2143ab');
  assert.equal(landingInput.safeParse({ ...layout, organization: 'unexpected' }).success, false);
  assert.equal(landingInput.safeParse({ ...layout, sections: [layout.sections[0], layout.sections[0]] }).success, false);
  assert.equal(landingInput.safeParse({ ...layout, theme: { ...layout.theme, font: 'bad-font' } }).success, false);
  assert.equal(landingInput.safeParse({
    ...layout, sections: [{ ...newLandingSection('venue', 'venue'), content: { mapUrl: 'javascript:alert(1)' } }],
  }).success, false);
  assert.deepEqual(readLandingInput({
    is: () => true, body: { configuration: JSON.stringify(layout) },
  }), parsed);
});

test('the builder checks authenticated ownership on reads and writes', async (t) => {
  const controller = landingPageController({});
  const actor = new Types.ObjectId();
  const eventId = new Types.ObjectId().toString();
  const find = t.mock.method(Event, 'findOne', async () => null);
  const request = { organization: { _id: actor }, params: { eventId } };
  await assert.rejects(controller.current(request, response()), { status: 404 });
  await assert.rejects(controller.update(request, response()), { status: 404 });
  for (const call of find.mock.calls) assert.deepEqual(call.arguments[0], { organization: actor, _id: eventId });
});

test('saving a draft writes the event configuration, survives hydration and rejects stale revisions', async (t) => {
  const event = new Event({
    organization: new Types.ObjectId(), name: 'Original name', slug: 'original-name',
    mode: 'online', venue: 'https://private.example.test/meeting', eventDate: new Date('2030-01-01'),
    startsAt: new Date('2030-01-01'), endsAt: new Date('2030-01-02'),
  });
  let stored;
  const save = t.mock.method(event, 'save', async () => {
    await event.validate();
    stored = event.toObject();
  });
  const controller = landingPageController({ media: {} });
  const find = t.mock.method(Event, 'findOne', async () => event);
  const request = {
    organization: { _id: event.organization }, params: { eventId: event.id },
    body: configuration(), is: () => false,
  };
  const result = await controller.update(request, response());
  assert.equal(result.configuration.revision, 1);
  assert.equal(result.event.venue, '');
  assert.equal(stored.publishingStatus, 'draft');

  find.mock.mockImplementation(async () => Event.hydrate(stored));
  const reloaded = await controller.current(request, response());
  assert.equal(reloaded.configuration.heading, request.body.heading);
  assert.equal(reloaded.configuration.theme.surface, 'dark');
  assert.deepEqual(reloaded.configuration.sections.map(({ type }) => type), [...sectionTypes].reverse());
  await assert.rejects(controller.update(request, response()), { status: 409 });
  assert.equal(save.mock.callCount(), 1);
});
