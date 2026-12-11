import { Registration } from '../models/Registration.js';
import { TicketCategory } from '../models/TicketCategory.js';
import { participantMatch, participantSort } from '../utils/participantFilters.js';
import { capacityView, registrationState } from './eventCapacity.js';

export const participantProjection = 'registrationId participantName participantEmail participantPhone ticketCategory registeredAt registrationStatus confirmationStatus';

export function eventTickets(eventId) {
  return TicketCategory.find({ event: eventId }).select('name capacity registrationCount active').sort({ name: 1 }).lean();
}

export function participantView(row, tickets) {
  const category = tickets.find((ticket) => String(ticket._id) === String(row.ticketCategory));
  return {
    registrationId: row.registrationId,
    name: row.participantName ?? null, email: row.participantEmail ?? null, phone: row.participantPhone ?? null,
    ticket: category?.name ?? null, registeredAt: row.registeredAt,
    status: row.registrationStatus || 'confirmed', confirmationStatus: row.confirmationStatus ?? 'not-recorded',
  };
}

function answerEntries(responses) {
  return new Map(responses instanceof Map ? responses : Object.entries(responses ?? {}));
}

export function historicalAnswers(row) {
  const values = answerEntries(row.responses);
  const answers = (row.fieldSnapshot ?? []).map(({ fieldId, label, type }) => {
    const value = values.get(fieldId) ?? null;
    values.delete(fieldId);
    return { fieldId, label, type, value };
  });
  for (const [fieldId, value] of values) answers.push({ fieldId, label: fieldId, type: Array.isArray(value) ? 'checkbox' : 'short-text', value });
  return answers;
}

export async function listParticipants(eventId, filters) {
  const match = participantMatch(eventId, filters);
  const { page, limit } = filters;
  const [rows, total, tickets] = await Promise.all([
    Registration.find(match).select(participantProjection).sort(participantSort(filters.sort)).skip((page - 1) * limit).limit(limit).lean(),
    Registration.countDocuments(match), eventTickets(eventId),
  ]);
  return { participants: rows.map((row) => participantView(row, tickets)), total, page, limit,
    tickets: tickets.map(({ _id, name }) => ({ id: _id, name })) };
}

function dateKey(date) {
  return date.toISOString().slice(0, 10);
}

const trendDays = 30;
const dayLength = 86400000;
const trendStart = (now) => Date.parse(`${dateKey(now)}T00:00:00Z`) - (trendDays - 1) * dayLength;

export function analyticsView(event, tickets, grouped, now) {
  const registrations = grouped.total[0]?.count ?? 0;
  const counts = new Map(grouped.byTicket.map(({ _id, count }) => [String(_id), count]));
  const byTicket = tickets.map((ticket) => ({ id: ticket._id, name: ticket.name, count: counts.get(String(ticket._id)) ?? 0 }));
  const unlisted = registrations - byTicket.reduce((sum, ticket) => sum + ticket.count, 0);
  if (unlisted > 0) byTicket.push({ id: 'unlisted', name: 'Unavailable category', count: unlisted });
  const inventory = { registered: registrations, tickets: [] };
  for (const ticket of tickets) {
    const recorded = counts.get(String(ticket._id)) ?? 0;
    const registrationCount = Math.max(ticket.registrationCount ?? 0, recorded);
    inventory.registered += registrationCount - recorded;
    inventory.tickets.push({ ...ticket, registrationCount });
  }
  const capacity = capacityView(event, inventory);
  const capacityLimit = event.maxCapacity ?? null;
  const days = new Map(grouped.trend.map(({ _id, count }) => [_id, count]));
  const trend = Array.from({ length: trendDays }, (_, index) => {
    const date = dateKey(new Date(trendStart(now) + index * dayLength));
    return { date, count: days.get(date) ?? 0 };
  });
  return {
    totals: { registrations, capacity: capacityLimit, remaining: capacity.remaining,
      utilization: capacityLimit ? Math.round(registrations / capacityLimit * 1000) / 10 : null },
    publishingStatus: event.publishingStatus,
    registrationState: event.registrationFields?.length ? registrationState(event, capacity, now) : 'closed',
    byTicket, trend, recent: grouped.recent.map((row) => participantView(row, tickets)),
  };
}

export async function eventAnalytics(event, now = new Date()) {
  const [tickets, results] = await Promise.all([
    eventTickets(event._id),
    Registration.aggregate([
      { $match: { event: event._id } },
      { $sort: { registeredAt: -1, _id: -1 } },
      { $facet: {
        total: [{ $count: 'count' }],
        byTicket: [{ $group: { _id: '$ticketCategory', count: { $sum: 1 } } }],
        trend: [
          { $match: { registeredAt: { $gte: new Date(trendStart(now)), $lte: now } } },
          { $group: { _id: { $dateToString: { format: '%Y-%m-%d', date: '$registeredAt', timezone: 'UTC' } }, count: { $sum: 1 } } },
        ],
        recent: [{ $limit: 5 }, { $project: Object.fromEntries(participantProjection.split(' ').map((key) => [key, 1])) }],
      } },
    ]),
  ]);
  return analyticsView(event, tickets, results[0] ?? { total: [], byTicket: [], trend: [], recent: [] }, now);
}
