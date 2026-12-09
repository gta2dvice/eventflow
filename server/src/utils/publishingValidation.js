import { z } from 'zod';

const capacity = z.number().int().min(1, 'Enter a whole number of at least 1.');
const instant = z.iso.datetime({ offset: true }).transform((value) => new Date(value));

export const ticketInput = z.strictObject({
  name: z.string().trim().min(1, 'Enter a ticket name.').max(120),
  description: z.string().trim().max(1000).optional().default(''),
  capacity,
});

export const ticketStatusInput = z.strictObject({ active: z.boolean() });

export const registrationSettingsInput = z.strictObject({
  maxCapacity: capacity,
  registrationStartsAt: instant,
  registrationEndsAt: instant,
}).refine(({ registrationStartsAt, registrationEndsAt }) => registrationStartsAt < registrationEndsAt, {
  path: ['registrationEndsAt'], message: 'Registration must close after it opens.',
});

export const publishingInput = z.strictObject({ action: z.enum(['publish', 'unpublish', 'open-registration', 'close-registration']) });

export const publicSlugPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
