import { Types } from 'mongoose';
import { z } from 'zod';

const filters = {
  q: z.string().trim().max(120).optional(),
  ticket: z.string().regex(/^[a-f0-9]{24}$/i, 'Choose a valid ticket category.').optional(),
  from: z.iso.date().optional(),
  to: z.iso.date().optional(),
  sort: z.enum(['oldest', 'newest']).default('newest'),
};

function orderedDates({ from, to }) {
  return !from || !to || from <= to;
}

const dateError = { path: ['to'], message: 'The end date must be on or after the start date.' };
const integer = (max, fallback) => z.string().regex(/^[1-9]\d{0,5}$/).transform(Number).pipe(z.number().int().max(max)).default(fallback);

export const participantListInput = z.strictObject({ ...filters, page: integer(100000, 1), limit: integer(100, 25) }).refine(orderedDates, dateError);
export const participantExportInput = z.strictObject(filters).refine(orderedDates, dateError);

export function participantMatch(eventId, { q, ticket, from, to }) {
  const match = { event: eventId };
  if (q) {
    const pattern = new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    match.$or = ['participantName', 'participantEmail', 'participantPhone', 'registrationId'].map((key) => ({ [key]: pattern }));
  }
  if (ticket) match.ticketCategory = new Types.ObjectId(ticket);
  if (from || to) {
    match.registeredAt = {};
    if (from) match.registeredAt.$gte = new Date(`${from}T00:00:00.000Z`);
    if (to) {
      const end = new Date(`${to}T00:00:00.000Z`);
      end.setUTCDate(end.getUTCDate() + 1);
      match.registeredAt.$lt = end;
    }
  }
  return match;
}

export function participantSort(sort) {
  const direction = sort === 'oldest' ? 1 : -1;
  return { registeredAt: direction, _id: direction };
}
