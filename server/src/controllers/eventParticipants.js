import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { Registration } from '../models/Registration.js';
import { eventAnalytics, eventTickets, historicalAnswers, listParticipants, participantProjection, participantView } from '../services/eventParticipants.js';
import { participantCsv, participantCsvColumns } from '../services/participantCsv.js';
import { ownedEvent } from '../utils/eventOwnership.js';
import { ApiError, send } from '../utils/http.js';
import { participantExportInput, participantListInput, participantMatch, participantSort } from '../utils/participantFilters.js';
import { validate } from '../utils/validation.js';

function eventView(event) {
  return { id: event._id, name: event.name, slug: event.slug };
}

export const eventParticipantsController = {
  async list(req, res) {
    const event = await ownedEvent(req);
    const filters = validate(participantListInput, req.query);
    return send(res, { event: eventView(event), ...await listParticipants(event._id, filters) });
  },

  async details(req, res) {
    const event = await ownedEvent(req);
    const { registrationId } = req.params;
    if (!registrationId || registrationId.length > 64) throw new ApiError(404, 'Registration not found.');
    const row = await Registration.findOne({ event: event._id, registrationId })
      .select(`${participantProjection} responses fieldSnapshot`).lean();
    if (!row) throw new ApiError(404, 'Registration not found.');
    return send(res, { ...participantView(row, await eventTickets(event._id)), answers: historicalAnswers(row) });
  },

  async analytics(req, res) {
    const event = await ownedEvent(req);
    return send(res, { event: eventView(event), ...await eventAnalytics(event) });
  },

  async exportCsv(req, res) {
    const event = await ownedEvent(req);
    const filters = validate(participantExportInput, req.query);
    const match = participantMatch(event._id, filters);
    match.registeredAt = { ...match.registeredAt, $lte: new Date() };
    const [columns, tickets] = await Promise.all([participantCsvColumns(match), eventTickets(event._id)]);
    res.attachment(`${event.slug}-participants.csv`);
    res.type('text/csv; charset=utf-8');
    await pipeline(Readable.from(participantCsv(match, participantSort(filters.sort), columns, tickets)), res);
  },
};
