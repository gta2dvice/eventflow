import { Registration } from '../models/Registration.js';
import { TicketCategory } from '../models/TicketCategory.js';

export async function loadInventory(events, session) {
  if (!events.length) return new Map();
  const eventIds = events.map((event) => event._id);
  const inventory = new Map(events.map((event) => [String(event._id), { registered: 0, tickets: [] }]));
  const ticketsQuery = TicketCategory.find({ event: { $in: eventIds } })
    .select('event name description capacity registrationCount active').sort({ createdAt: 1, _id: 1 }).lean();
  const countsQuery = Registration.aggregate([
    { $match: { event: { $in: eventIds } } },
    { $group: { _id: { event: '$event', ticket: '$ticketCategory' }, count: { $sum: 1 } } },
  ]);
  // MongoDB transactions require sequential operations on a shared session.
  const [tickets, counts] = session
    ? [await ticketsQuery.session(session), await countsQuery.session(session)]
    : await Promise.all([ticketsQuery, countsQuery]);
  const countsByTicket = new Map();
  for (const { _id, count } of counts) {
    const entry = inventory.get(String(_id.event));
    if (!entry) continue;
    entry.registered += count;
    countsByTicket.set(`${_id.event}:${_id.ticket}`, count);
  }
  for (const ticket of tickets) {
    const entry = inventory.get(String(ticket.event));
    const recorded = countsByTicket.get(`${ticket.event}:${ticket._id}`) ?? 0;
    const registrationCount = Math.max(ticket.registrationCount ?? 0, recorded);
    entry.registered += registrationCount - recorded;
    entry.tickets.push({ ...ticket, registrationCount });
  }
  return inventory;
}

export function registrationSettingsValid(event) {
  const opensAt = event.registrationStartsAt?.getTime();
  const closesAt = event.registrationEndsAt?.getTime();
  return Number.isSafeInteger(event.maxCapacity) && event.maxCapacity > 0 &&
    Number.isFinite(opensAt) && Number.isFinite(closesAt) && opensAt < closesAt && closesAt <= event.endsAt?.getTime();
}

export function capacityView(event, inventory) {
  const registered = Math.max(event.registrationCount ?? 0, inventory.registered);
  const eventRemaining = event.maxCapacity == null ? null : Math.max(0, event.maxCapacity - registered);
  const tickets = inventory.tickets.map((ticket) => {
    const active = ticket.active !== false;
    const registered = ticket.registrationCount ?? 0;
    const remaining = Math.max(0, ticket.capacity - registered);
    return {
      id: ticket._id, name: ticket.name, description: ticket.description ?? '', capacity: ticket.capacity,
      active, registered, remaining, available: active ? Math.min(remaining, eventRemaining ?? remaining) : 0,
    };
  });
  const ticketRemaining = tickets.reduce((sum, ticket) => Math.min(Number.MAX_SAFE_INTEGER, sum + ticket.available), 0);
  return { registered, remaining: Math.min(eventRemaining ?? ticketRemaining, ticketRemaining), tickets };
}

export function registrationState(event, capacity, now = new Date()) {
  if (event.publishingStatus !== 'published' || event.registrationStatus !== 'open' ||
      !registrationSettingsValid(event) || now >= event.registrationEndsAt) return 'closed';
  if (now < event.registrationStartsAt) return 'upcoming';
  return capacity.remaining > 0 ? 'open' : 'sold-out';
}
