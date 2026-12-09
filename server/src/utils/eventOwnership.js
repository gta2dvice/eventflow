import { isObjectIdOrHexString } from 'mongoose';
import { Event } from '../models/Event.js';
import { ApiError } from './http.js';

export function ownership(req) {
  return { organization: req.organization._id };
}

export function eventFilter(req) {
  if (!isObjectIdOrHexString(req.params.eventId)) throw new ApiError(404, 'Event not found.');
  return { ...ownership(req), _id: req.params.eventId };
}

export async function ownedEvent(req) {
  const event = await Event.findOne(eventFilter(req));
  if (!event) throw new ApiError(404, 'Event not found.');
  return event;
}

export function assertEditable(event) {
  if (event.publishingStatus === 'cancelled') throw new ApiError(409, 'Cancelled events are read-only.');
}
