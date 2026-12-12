import mongoose, { isObjectIdOrHexString } from 'mongoose';
import { Event } from '../models/Event.js';
import { TicketCategory } from '../models/TicketCategory.js';
import { capacityView, loadInventory, registrationState } from '../services/eventCapacity.js';
import { assertEditable, ownedEvent } from '../utils/eventOwnership.js';
import { ApiError, send } from '../utils/http.js';
import { registrationSettingsInput, ticketInput, ticketStatusInput } from '../utils/publishingValidation.js';
import { validate } from '../utils/validation.js';

async function inventoryView(event) {
  const inventory = (await loadInventory([event])).get(String(event._id));
  const capacity = capacityView(event, inventory);
  return {
    event: { id: event.id, name: event.name, endsAt: event.endsAt, publishingStatus: event.publishingStatus },
    maxCapacity: event.maxCapacity ?? null,
    registrationStartsAt: event.registrationStartsAt ?? null,
    registrationEndsAt: event.registrationEndsAt ?? null,
    registrationStatus: event.registrationStatus,
    registrationState: registrationState(event, capacity),
    ...capacity,
  };
}

async function ticketForEvent(req, event) {
  const { ticketId } = req.params;
  if (!isObjectIdOrHexString(ticketId)) throw new ApiError(404, 'Ticket category not found.');
  const ticket = await TicketCategory.findOne({ _id: ticketId, event: event._id });
  if (!ticket) throw new ApiError(404, 'Ticket category not found.');
  return ticket;
}

async function withUniqueName(write) {
  try {
    return await write();
  } catch (error) {
    if (error.code === 11000) throw new ApiError(409, 'A ticket category with this name already exists.', { name: 'Use a different name.' });
    throw error;
  }
}

export const ticketsController = {
  async current(req, res) {
    return send(res, await inventoryView(await ownedEvent(req)));
  },

  async create(req, res) {
    const event = await ownedEvent(req);
    assertEditable(event);
    const input = validate(ticketInput, req.body);
    const data = { ...input, event: event._id };
    if (req.app?.locals.demoMode) {
      // Lock the same event document that demo reset deletes before adding a dependent record.
      await withUniqueName(() => mongoose.connection.transaction(async session => {
        const locked = await Event.findOneAndUpdate(
          { _id: event._id, organization: req.organization._id }, { $inc: { __v: 1 } }, { session }
        );
        if (!locked) throw new ApiError(404, 'Event not found.');
        assertEditable(locked);
        await TicketCategory.create([data], { session });
      }));
    } else {
      await withUniqueName(() => TicketCategory.create(data));
    }
    return send(res, await inventoryView(event), 201);
  },

  async update(req, res) {
    const event = await ownedEvent(req);
    assertEditable(event);
    const ticket = await ticketForEvent(req, event);
    const input = validate(Object.hasOwn(req.body ?? {}, 'active') ? ticketStatusInput : ticketInput, req.body);
    if (input.capacity != null) {
      const view = await inventoryView(event);
      const counted = view.tickets.find(({ id }) => String(id) === ticket.id)?.registered ?? 0;
      const registered = Math.max(counted, ticket.registrationCount ?? 0);
      if (input.capacity < registered) {
        throw new ApiError(409, 'Capacity cannot be below the registration count.', { capacity: `Enter at least ${registered}.` });
      }
    }
    const filter = { _id: ticket._id, event: event._id, __v: ticket.__v };
    if (input.capacity != null) filter.$or = [{ registrationCount: { $lte: input.capacity } }, { registrationCount: { $exists: false } }];
    const updated = await withUniqueName(() => TicketCategory.findOneAndUpdate(filter, {
      $set: input, $inc: { __v: 1 },
    }, { runValidators: true }));
    if (!updated) throw new ApiError(409, 'This ticket changed while you were editing. Refresh and try again.');
    return send(res, await inventoryView(event));
  },

  async remove(req, res) {
    const event = await ownedEvent(req);
    assertEditable(event);
    const ticket = await ticketForEvent(req, event);
    const view = await inventoryView(event);
    const registered = view.tickets.find(({ id }) => String(id) === ticket.id)?.registered ?? 0;
    if (registered || ticket.registrationCount) throw new ApiError(409, 'This ticket has registrations. Deactivate it instead.');
    const deleted = await TicketCategory.findOneAndDelete({
      _id: ticket._id, event: event._id, __v: ticket.__v,
      $or: [{ registrationCount: 0 }, { registrationCount: { $exists: false } }],
    });
    if (!deleted) throw new ApiError(409, 'This ticket changed while you were editing. Refresh and try again.');
    return send(res, await inventoryView(event));
  },

  async settings(req, res) {
    const event = await ownedEvent(req);
    assertEditable(event);
    const input = validate(registrationSettingsInput, req.body);
    const previous = await inventoryView(event);
    if (input.maxCapacity < previous.registered) {
      throw new ApiError(409, 'Event capacity cannot be below the registration count.', { maxCapacity: `Enter at least ${previous.registered}.` });
    }
    if (input.registrationEndsAt > event.endsAt) {
      throw new ApiError(400, 'Registration must close by the end of the event.', { registrationEndsAt: 'Choose a time on or before the event ends.' });
    }
    event.set(input);
    await event.save();
    return send(res, await inventoryView(event));
  },
};
