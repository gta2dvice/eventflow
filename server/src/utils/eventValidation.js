import { z } from 'zod';
import { phonePattern } from '../models/shared.js';

const text = (max) => z.string().trim().max(max).optional().default('');
const instant = z.iso.datetime({ offset: true }).transform((value) => new Date(value));
const timeZone = z.string().trim().max(80).refine((value) => {
  try {
    new Intl.DateTimeFormat('en', { timeZone: value });
    return Boolean(value);
  } catch {
    return false;
  }
}, 'Use a valid time zone.');
const removeImage = z.union([z.literal(true), z.literal('true')]).optional();

export const eventInput = z.strictObject({
  name: z.string().trim().min(2, 'Enter an event name.').max(160),
  description: z.string().trim().min(1, 'Enter a description.').max(5000),
  category: z.string().trim().min(1, 'Enter a category.').max(100),
  startsAt: instant,
  endsAt: instant,
  timeZone: timeZone.default('UTC'),
  mode: z.enum(['online', 'offline']),
  venue: text(500),
  organizerName: z.string().trim().min(1, 'Enter an organizer name.').max(120),
  organizerDetails: text(1000),
  contactEmail: z.string().trim().toLowerCase().max(254).pipe(z.email('Enter a valid contact email.')),
  contactPhone: text(25).refine((value) => {
    if (!value) return true;
    const digits = value.replace(/\D/g, '').length;
    return phonePattern.test(value) && digits >= 7 && digits <= 15;
  }, 'Enter a phone number with 7 to 15 digits.'),
  removeBanner: removeImage,
  removeLogo: removeImage,
}).superRefine((data, context) => {
  if (data.endsAt <= data.startsAt) {
    context.addIssue({ code: 'custom', path: ['endsAt'], message: 'End time must be after start time.' });
  }
  if (data.mode === 'offline' && !data.venue) {
    context.addIssue({ code: 'custom', path: ['venue'], message: 'Enter a venue for an in-person event.' });
  }
  if (data.mode === 'online' && data.venue && URL.parse(data.venue)?.protocol !== 'https:') {
    context.addIssue({ code: 'custom', path: ['venue'], message: 'The meeting link must use HTTPS.' });
  }
});

export const eventListInput = z.strictObject({
  q: text(100),
  status: z.enum(['draft', 'published', 'unpublished', 'cancelled']).optional(),
  page: z.string().regex(/^[1-9][0-9]{0,5}$/).transform(Number).optional().default(1),
});

export function eventFields(input) {
  const { organizerName, organizerDetails, contactEmail, contactPhone, removeBanner, removeLogo, ...details } = input;
  return {
    ...details,
    eventDate: details.startsAt,
    organizer: { name: organizerName, details: organizerDetails },
    contact: { email: contactEmail, phone: contactPhone || undefined },
  };
}

export function eventSlug(name, id) {
  const base = name.normalize('NFKD').replace(/\p{Mark}/gu, '').toLowerCase()
    .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 150).replace(/-$/, '');
  return `${base || 'event'}-${id}`;
}
