import { Event } from '../models/Event.js';
import { capacityView, loadInventory, registrationState } from '../services/eventCapacity.js';
import { publicEventView, publishingChecklist } from '../services/eventPublishing.js';
import { assertEditable, ownedEvent } from '../utils/eventOwnership.js';
import { ApiError, send } from '../utils/http.js';
import { publicSlugPattern, publishingInput } from '../utils/publishingValidation.js';
import { validate } from '../utils/validation.js';

async function eventCapacity(event) {
  return capacityView(event, (await loadInventory([event])).get(String(event._id)));
}

function publishingView(event, capacity, checklist, now) {
  const ready = Object.values(checklist).every(Boolean);
  return {
    event: { id: event.id, name: event.name, slug: event.slug, publishingStatus: event.publishingStatus },
    registrationStatus: event.registrationStatus,
    registrationState: registrationState(event, capacity, now),
    canOpenRegistration: ready && event.publishingStatus === 'published' && event.registrationEndsAt > now && capacity.remaining > 0,
    checklist, ready,
  };
}

async function view(event, now = new Date()) {
  const capacity = await eventCapacity(event);
  return publishingView(event, capacity, publishingChecklist(event, capacity), now);
}

export const publishingController = {
  async current(req, res) {
    return send(res, await view(await ownedEvent(req)));
  },

  async update(req, res) {
    const event = await ownedEvent(req);
    assertEditable(event);
    const { action } = validate(publishingInput, req.body);
    const now = new Date();
    const capacity = await eventCapacity(event);
    const checklist = publishingChecklist(event, capacity);
    const current = publishingView(event, capacity, checklist, now);

    switch (action) {
      case 'publish':
        if (!current.ready) throw new ApiError(409, 'Complete the publishing checklist first.');
        event.publishingStatus = 'published';
        break;
      case 'unpublish':
        if (event.publishingStatus !== 'published') throw new ApiError(409, 'Only published events can be unpublished.');
        event.publishingStatus = 'unpublished';
        event.registrationStatus = 'closed';
        break;
      case 'open-registration':
        if (!current.canOpenRegistration) {
          throw new ApiError(409, 'Publish a ready event with an unexpired registration window and at least one available seat before opening registrations.');
        }
        event.registrationStatus = 'open';
        break;
      case 'close-registration':
        event.registrationStatus = 'closed';
        break;
    }
    await event.save();
    return send(res, publishingView(event, capacity, checklist, now));
  },

  async publicEvent(req, res) {
    const { slug } = req.params;
    if (slug.length > 180 || !publicSlugPattern.test(slug)) throw new ApiError(404, 'Event not found.');
    const event = await Event.findOne({ slug, publishingStatus: 'published' })
      .select('slug name description category mode venue startsAt endsAt timeZone banner.url logo.url landingPage registrationFields maxCapacity registrationCount registrationStartsAt registrationEndsAt registrationStatus publishingStatus').lean();
    if (!event) throw new ApiError(404, 'Event not found.');
    const capacity = await eventCapacity(event);
    const state = event.registrationFields?.length ? registrationState(event, capacity) : 'closed';
    return send(res, publicEventView(event, capacity, state));
  },
};
