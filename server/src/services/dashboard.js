import { Event } from '../models/Event.js';
import { Registration } from '../models/Registration.js';

const eventPreview = 'name slug startsAt endsAt mode venue publishingStatus registrationCount';
const previewLimit = 5;

export async function getDashboard(organizationId, now = new Date()) {
  const owned = { organization: organizationId };
  const [totalEvents, activeEvents, upcomingEvents, pastEvents, recentRegistrations, registrationTotals] = await Promise.all([
    Event.countDocuments(owned),
    Event.countDocuments({ ...owned, publishingStatus: 'published', endsAt: { $gte: now } }),
    Event.find({ ...owned, startsAt: { $gte: now }, publishingStatus: { $ne: 'cancelled' } })
      .select(eventPreview).sort({ startsAt: 1, _id: 1 }).limit(previewLimit).lean(),
    Event.find({ ...owned, endsAt: { $lt: now }, publishingStatus: { $ne: 'cancelled' } })
      .select(eventPreview).sort({ endsAt: -1, _id: -1 }).limit(previewLimit).lean(),
    Event.aggregate([
      { $match: owned },
      {
        $lookup: {
          from: Registration.collection.name,
          localField: '_id',
          foreignField: 'event',
          pipeline: [
            { $sort: { registeredAt: -1, _id: -1 } },
            { $limit: previewLimit },
            { $project: { participantName: 1, participantEmail: 1, registrationId: 1, registeredAt: 1 } },
          ],
          as: 'registrations',
        },
      },
      { $unwind: '$registrations' },
      { $sort: { 'registrations.registeredAt': -1, 'registrations._id': -1 } },
      { $limit: previewLimit },
      { $replaceWith: { $mergeObjects: ['$registrations', { eventName: '$name', eventId: '$_id' }] } },
    ]),
    Event.aggregate([
      { $match: owned },
      {
        $lookup: {
          from: Registration.collection.name,
          localField: '_id',
          foreignField: 'event',
          pipeline: [{ $count: 'count' }],
          as: 'registrationTotals',
        },
      },
      { $group: { _id: null, count: { $sum: { $ifNull: [{ $first: '$registrationTotals.count' }, 0] } } } },
    ]),
  ]);

  return {
    totals: { events: totalEvents, activeEvents, registrations: registrationTotals[0]?.count ?? 0 },
    upcomingEvents, pastEvents, recentRegistrations,
  };
}
