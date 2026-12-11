import { Types } from 'mongoose';
import { saveEvent } from '../services/eventMedia.js';
import { eventFilter, ownedEvent, ownership } from '../utils/eventOwnership.js';
import { Event } from '../models/Event.js';
import { capacityView, loadInventory, registrationState } from '../services/eventCapacity.js';
import { ApiError, send } from '../utils/http.js';
import { eventFields, eventInput, eventListInput, eventSlug } from '../utils/eventValidation.js';
import { validate } from '../utils/validation.js';

const pageSize = 12;
const listFields = 'name slug category mode venue startsAt endsAt timeZone publishingStatus registrationStatus registrationCount registrationStartsAt registrationEndsAt maxCapacity logo banner';

function eventView(event, inventory = { registered: 0, tickets: [] }) {
  const {
    _id, name, slug, description, category, mode, venue, startsAt, endsAt, timeZone,
    organizer, contact, banner, logo, publishingStatus, createdAt, updatedAt,
  } = event;
  const capacity = capacityView(event, inventory);
  return {
    id: _id, name, slug, description, category, mode, venue, startsAt, endsAt, timeZone,
    organizer, contact, bannerUrl: banner?.url ?? null, logoUrl: logo?.url ?? null,
    publishingStatus, registrationState: registrationState(event, capacity), registrationCount: capacity.registered, createdAt, updatedAt,
  };
}

async function eventWithInventory(event) {
  return eventView(event, (await loadInventory([event])).get(String(event._id)));
}

export function eventController({ media }) {
  return {
    async list(req, res) {
      const { q, status, page } = validate(eventListInput, req.query);
      const filter = ownership(req);
      if (status) filter.publishingStatus = status;
      if (q) {
        const escaped = q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        filter.$or = [{ name: new RegExp(escaped, 'i') }, { category: new RegExp(escaped, 'i') }];
      }
      const [events, total] = await Promise.all([
        Event.find(filter).select(listFields).sort({ startsAt: -1, _id: -1 })
          .skip((page - 1) * pageSize).limit(pageSize).lean(),
        Event.countDocuments(filter),
      ]);
      const inventory = await loadInventory(events);
      return send(res, { events: events.map((event) => eventView(event, inventory.get(String(event._id)))), page, pageSize, total });
    },

    async create(req, res) {
      const input = validate(eventInput, req.body);
      const id = new Types.ObjectId();
      const event = new Event({ _id: id, ...ownership(req), ...eventFields(input), slug: eventSlug(input.name, id) });
      await saveEvent(event, input, req, media);
      return send(res, eventView(event), 201);
    },

    async current(req, res) {
      return send(res, await eventWithInventory(await ownedEvent(req)));
    },

    async update(req, res) {
      const event = await ownedEvent(req);
      if (event.publishingStatus === 'cancelled') throw new ApiError(409, 'Cancelled events are read-only.');
      const input = validate(eventInput, req.body);
      if (event.registrationEndsAt > input.endsAt) {
        throw new ApiError(400, 'Update the registration window before moving the event end earlier.', { endsAt: 'Event end must be on or after registration closes.' });
      }
      event.set(eventFields(input));
      await saveEvent(event, input, req, media);
      return send(res, await eventWithInventory(event));
    },

    async cancel(req, res) {
      const filter = eventFilter(req);
      const event = await Event.findOneAndUpdate({ ...filter, publishingStatus: { $ne: 'cancelled' } }, {
        $set: { publishingStatus: 'cancelled', registrationStatus: 'closed' },
        $inc: { __v: 1 },
      }, { returnDocument: 'after' });
      if (event) return send(res, eventView(event));
      return send(res, eventView(await ownedEvent(req)));
    },
  };
}
