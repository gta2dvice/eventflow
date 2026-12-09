import { createHash } from 'node:crypto';
import { sectionDefinitions } from '../../../shared/landingPage.mjs';
import { eventInput } from '../utils/eventValidation.js';
import { landingInput } from '../utils/landingValidation.js';
import { registrationFormInput } from '../utils/registrationFormValidation.js';
import { registrationSettingsValid } from './eventCapacity.js';

function iso(value) {
  return Number.isFinite(value?.getTime()) ? value.toISOString() : undefined;
}

export function publishingChecklist(event, capacity) {
  const details = eventInput.safeParse({
    name: event.name, description: event.description, category: event.category, mode: event.mode,
    startsAt: iso(event.startsAt), endsAt: iso(event.endsAt), timeZone: event.timeZone, venue: event.venue,
    organizerName: event.organizer?.name, organizerDetails: event.organizer?.details,
    contactEmail: event.contact?.email, contactPhone: event.contact?.phone,
  });
  const landing = event.landingPage?.toObject?.() ?? event.landingPage;
  const fields = publicFields(event.registrationFields, true);
  return {
    details: details.success,
    landing: Boolean(landingInput.safeParse(landing).success && landing.revision > 0),
    form: fields.length > 0 && registrationFormInput.safeParse({ revision: 0, fields }).success,
    tickets: capacity.tickets.some((ticket) => ticket.active && ticket.capacity > 0),
    settings: registrationSettingsValid(event) && event.maxCapacity >= capacity.registered,
  };
}

function https(value) {
  return typeof value === 'string' && URL.parse(value)?.protocol === 'https:' ? value : '';
}

function sectionText(source, definitions) {
  return Object.fromEntries(definitions.map(([key, , , kind]) => {
    const value = source?.[key];
    return [key, kind === 'url' ? https(value) : typeof value === 'string' ? value : ''];
  }));
}

function publicLanding(event) {
  const landing = event.landingPage;
  return {
    heading: landing?.heading || event.name,
    description: landing?.description || event.description || '',
    highlights: landing?.highlights ?? [],
    theme: {
      primaryColor: landing?.theme?.primaryColor,
      font: landing?.theme?.font,
      surface: landing?.theme?.surface,
      heroAlignment: landing?.theme?.heroAlignment,
    },
    sections: (landing?.sections ?? []).filter(({ type }) => Object.hasOwn(sectionDefinitions, type)).map((section) => {
      const definition = sectionDefinitions[section.type];
      const content = sectionText(section.content, definition.fields);
      if (definition.entries) {
        const items = section.content?.items;
        content.items = Array.isArray(items) ? items.map((item) => sectionText(item, definition.entries)) : [];
      }
      return { sectionId: section.sectionId, type: section.type, heading: section.heading, content };
    }),
  };
}

function publicFields(fields = [], includeMapping = false) {
  return fields.map(({ fieldId, label, type, options, required, participantProperty }) => ({
    fieldId, label, type, options: options ?? [], required: required ?? false,
    ...(includeMapping && participantProperty ? { participantProperty } : {}),
  }));
}

export function registrationFormToken(fields) {
  return createHash('sha256').update(JSON.stringify(publicFields(fields, true))).digest('hex');
}

export function publicEventView(event, capacity, state) {
  return {
    event: {
      slug: event.slug, name: event.name, category: event.category, mode: event.mode,
      startsAt: event.startsAt, endsAt: event.endsAt, timeZone: event.timeZone,
      venue: event.mode === 'offline' ? event.venue : undefined,
      bannerUrl: https(event.banner?.url) || null, logoUrl: https(event.logo?.url) || null,
    },
    configuration: publicLanding(event),
    fields: publicFields(event.registrationFields),
    formToken: registrationFormToken(event.registrationFields),
    tickets: capacity.tickets.filter(({ active }) => active).map(({ id, name, description, available }) => ({
      id, name, description, remaining: available,
    })),
    registration: {
      state, remaining: capacity.remaining,
      opensAt: event.registrationStartsAt ?? null, closesAt: event.registrationEndsAt ?? null,
    },
  };
}
