export const landingFonts = {
  system: 'Modern sans',
  serif: 'Editorial serif',
  condensed: 'Condensed sans',
};

export const landingThemes = {
  light: 'Light',
  warm: 'Warm',
  dark: 'Dark',
};

export const sectionDefinitions = {
  about: { title: 'About the Event', fields: [['body', 'About the event', 2000]] },
  schedule: {
    title: 'Event Schedule', fields: [], item: 'session',
    entries: [['time', 'Time or time range', 90], ['title', 'Session title', 160], ['description', 'Session details', 450]],
  },
  speakers: {
    title: 'Speakers / Guests', fields: [], item: 'speaker or guest',
    entries: [['name', 'Name', 160], ['role', 'Role or affiliation', 160], ['bio', 'Short bio', 450]],
  },
  sponsors: {
    title: 'Sponsors', fields: [], item: 'sponsor',
    entries: [['name', 'Sponsor name', 160], ['description', 'Sponsor details', 450], ['website', 'Website', 500, 'url']],
  },
  venue: {
    title: 'Venue Details',
    fields: [['name', 'Venue name', 160], ['address', 'Address', 450], ['details', 'Accessibility, directions or online access details', 750], ['mapUrl', 'Map link', 500, 'url']],
  },
  faq: {
    title: 'FAQs', fields: [], item: 'question',
    entries: [['question', 'Question', 250], ['answer', 'Answer', 750]],
  },
  contact: {
    title: 'Contact Information',
    fields: [['name', 'Contact name', 160], ['email', 'Public email', 254, 'email'], ['phone', 'Public phone', 30, 'tel'], ['details', 'Additional details', 750]],
  },
};

export const sectionTypes = Object.keys(sectionDefinitions);
export const landingLimits = { sections: 14, entries: 12, highlights: 8, bytes: 120000 };

export function newLandingSection(type, sectionId) {
  const definition = sectionDefinitions[type];
  return {
    sectionId, type, heading: definition.title,
    content: Object.fromEntries([
      ...definition.fields.map(([key]) => [key, '']),
      ...(definition.entries ? [['items', []]] : []),
    ]),
  };
}

export function newLandingEntry(type) {
  return Object.fromEntries(sectionDefinitions[type].entries.map(([key]) => [key, '']));
}
