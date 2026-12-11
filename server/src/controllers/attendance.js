import { randomBytes } from 'node:crypto';
import mongoose from 'mongoose';
import { Event } from '../models/Event.js';
import { Registration } from '../models/Registration.js';
import { TicketCategory } from '../models/TicketCategory.js';
import { ownedEvent, eventFilter, assertEditable } from '../utils/eventOwnership.js';
import { ApiError, send } from '../utils/http.js';
import { csvRow } from '../services/participantCsv.js';
import { newTicket, scanCredential } from '../services/ticketCredentials.js';
import { renderDocument } from '../services/attendancePdf.js';

const token = () => randomBytes(32).toString('hex');
const publicId = /^[0-9a-f]{64}$/;
const eligible = { $nin: ['cancelled','revoked'] };
const registrationId = /^[a-zA-Z0-9_-]{1,64}$/;
function invalid(message) { throw new ApiError(400, message); }

export function checkWindow(event, now) {
  assertEditable(event);
  if (!event.attendanceEnabled) throw new ApiError(409, 'Attendance is disabled.');
  if (now < (event.checkInStartsAt || event.startsAt) || now >= (event.checkInEndsAt || event.endsAt))
    throw new ApiError(409, 'The check-in window is closed.');
}
export function certificateGate(event, now) {
  assertEditable(event);
  if (!event.certificatesEnabled || now < event.endsAt) throw new ApiError(409, 'Enable certificates after the event ends to issue them.');
}

function config(e) {
  return { attendanceEnabled: !!e.attendanceEnabled, certificatesEnabled: !!e.certificatesEnabled,
    publicCertificateNames: !!e.publicCertificateNames, certificateTitle: e.certificateTitle || 'Certificate of Attendance',
    checkInStartsAt: e.checkInStartsAt || e.startsAt, checkInEndsAt: e.checkInEndsAt || e.endsAt };
}

export async function settings(req, res) {
  const e = await ownedEvent(req);
  assertEditable(e);
  const fields = {};
  for (const [key, value] of Object.entries(req.body ?? {})) {
    if (['attendanceEnabled', 'certificatesEnabled', 'publicCertificateNames'].includes(key) && typeof value === 'boolean') fields[key] = value;
    else if (['checkInStartsAt','checkInEndsAt'].includes(key) && typeof value === 'string' && Number.isFinite(Date.parse(value))) fields[key] = new Date(value);
    else if (key === 'certificateTitle' && typeof value === 'string' && value.trim() && value.length <= 120) fields[key] = value.trim();
    else invalid('Invalid attendance setting.');
  }
  Object.assign(e, fields);
  const values = config(e);
  if (values.checkInEndsAt <= values.checkInStartsAt) invalid('Check-in must end after opening.');
  const updated = await Event.updateOne({ ...eventFilter(req), __v: e.__v, publishingStatus: { $ne: 'cancelled' } }, { $set: fields, $inc: { __v: 1 } });
  if (!updated.matchedCount) throw new ApiError(409, 'Event changed. Refresh and retry.');
  return send(res, values);
}

// Write the event in the same transaction so cancellation and window edits serialize with admission.
async function locked(req, operation) {
  return mongoose.connection.transaction(async session => {
    const e = await Event.findOneAndUpdate(eventFilter(req), { $inc: { __v: 1 } }, { returnDocument: 'after', session });
    if (!e) throw new ApiError(404, 'Event not found.');
    return operation(e, session);
  });
}
export async function admit(req, res) {
  const value = req.body?.credential;
  if (typeof value !== 'string' || !registrationId.test(value)) invalid('Enter a valid QR credential or registration ID.');
  const result = await locked(req, async (e, session) => {
    const now = new Date();
    checkWindow(e, now);
    const filter = { event: e._id, ...(publicId.test(value) ? { scanKey: value } : { registrationId: value }) };
    const row = await Registration.findOneAndUpdate({ ...filter, registrationStatus: eligible, checkedInAt: null }, { $set: { checkedInAt: now, checkedInBy: req.organization._id } }, { returnDocument: 'after', session });
    const participant = row || await Registration.findOne({ ...filter, registrationStatus: eligible }).session(session);
    if (!participant) throw new ApiError(404, 'Ticket is invalid for this event.');
    return { duplicate: !row, name: participant.participantName, checkedInAt: participant.checkedInAt };
  });
  return send(res, result);
}

export async function centre(req, res) {
  const e = await ownedEvent(req);
  const tickets = await TicketCategory.find({ event: e._id }).select('name').lean();
  const rows = await Registration.find({ event: e._id }).select('registrationId registrationStatus participantName checkedInAt ticketCategory certificate.id certificate.revokedAt').sort({ checkedInAt: -1, registrationId: 1 }).lean();
  const categories = new Map(tickets.map(t => [String(t._id), { name: t.name, total: 0, attended: 0 }]));
  const hours = new Map();
  const people = rows.map(r => {
    const category = categories.get(String(r.ticketCategory));
    if (category) category.total++;
    if (r.checkedInAt) {
      if (category) category.attended++;
      const hour = r.checkedInAt.toISOString().slice(0,13) + ':00Z';
      hours.set(hour, (hours.get(hour) || 0) + 1);
    }
    return { eligible: e.publishingStatus !== 'cancelled' && !['cancelled','revoked'].includes(r.registrationStatus), registrationId: r.registrationId, name: r.participantName, category: category?.name || 'Unknown',
      checkedInAt: r.checkedInAt, certificateId: r.certificate?.id, revoked: !!r.certificate?.revokedAt };
  });
  if (req.path.endsWith('.csv')) {
    const { q = '', status = '', category = '' } = req.query;
    if ([q,status,category].some(v => typeof v !== 'string' || v.length > 160)) invalid('Invalid export filter.');
    const filtered = people.filter(r => (!category || r.category === category) && (!status || status === (r.checkedInAt ? 'attended' : 'pending')) &&
      (r.registrationId + ' ' + (r.name || '')).toLowerCase().includes(q.toLowerCase()));
    res.attachment(e.slug + '-attendance.csv');
    return res.type('text/csv').send('\ufeff' + csvRow(['Registration ID','Name','Category','Check-in UTC']) + filtered.map(r => csvRow([r.registrationId,r.name,r.category,r.checkedInAt?.toISOString()])).join(''));
  }
  return send(res, { name: e.name, cancelled: e.publishingStatus === 'cancelled', settings: config(e), people, categories: [...categories.values()],
    trend: [...hours].sort(([a],[b]) => a.localeCompare(b)).map(([hour,count]) => ({hour,count})) });
}

export async function ticketLink(req,res) {
  const e = await ownedEvent(req);
  const filter = { event: e._id, registrationId: req.params.id };
  await Registration.updateOne({ ...filter, ticketToken: null }, { $set: newTicket() });
  const row = await Registration.findOne(filter).select('+ticketToken');
  if (!row) throw new ApiError(404,'Participant not found.');
  return send(res, { path: '/ticket/' + row.ticketToken });
}
export async function issue(req,res) {
  if (!req.body || typeof req.body !== 'object' || Array.isArray(req.body) || Object.keys(req.body).some(key => !['registrationId','all'].includes(key))) invalid('Invalid certificate request.');
  const id = req.body.registrationId;
  if (id === undefined && req.body.all !== true) invalid('Select a participant or explicitly request bulk issuance.');
  if (id !== undefined && (typeof id !== 'string' || !registrationId.test(id))) invalid('Invalid registration ID.');
  const count = await locked(req, (e, session) => issueCertificates(e, session, id, req.organization.name));
  return send(res,{ issued: count });
}

export async function issueCertificates(e, session, id, organizer) {
    certificateGate(e,new Date());
    const query = { event: e._id, registrationStatus: eligible, checkedInAt: { $type: 'date' }, ...(id && { registrationId: id }) };
    if (id && !await Registration.exists(query).session(session)) throw new ApiError(409,'An attended registration is required.');
    let issued = 0;
    for await (const row of Registration.find({ ...query, 'certificate.id': { $exists: false } }).session(session).cursor()) {
      const certificate = { id: token(), name: row.participantName || 'Participant', organizer,
        eventName: e.name, color: e.landingPage?.theme?.primaryColor || '#4338ca', eventDate: e.endsAt, issuedAt: new Date(), title: config(e).certificateTitle };
      await Registration.updateOne({ _id: row._id, event: e._id }, { $set: { certificate } }, { session });
      issued++;
    }
    return issued;
}
export async function preview(req, res) {
  const event = await ownedEvent(req);
  const sample = {
    name: 'Sample Participant', organizer: req.organization.name,
    title: config(event).certificateTitle, eventName: event.name, eventDate: event.endsAt,
  };
  return renderDocument(res, { color: event.landingPage?.theme?.primaryColor }, null, sample);
}

export async function revoke(req,res) {
  const e = await ownedEvent(req);
  const reason = req.body?.reason;
  if (typeof reason !== 'string' || !reason.trim() || reason.length > 240) invalid('Provide a reason of up to 240 characters.');
  await revokeCertificate(e, req.params.id, reason);
  return send(res,{ revoked: true });
}
export async function revokeCertificate(e, id, reason, session) {
  const result = await Registration.updateOne({ event: e._id, 'certificate.id': id, 'certificate.revokedAt': null },
    { $set: { 'certificate.revokedAt': new Date(), 'certificate.reason': reason.trim() } }, { session });
  if (!result.matchedCount) throw new ApiError(404,'Active certificate not found.');
}
export async function verify(req,res) {
  const id = req.params.id;
  if (!publicId.test(id)) throw new ApiError(404,'Certificate not found.');
  const r = await Registration.findOne({ 'certificate.id': id }).select('event registrationStatus certificate').lean();
  const e = r && await Event.findById(r.event).select('publicCertificateNames publishingStatus').lean();
  if (!e) throw new ApiError(404,'Certificate not found.');
  const c = r.certificate;
  if (c.revokedAt || ['cancelled','revoked'].includes(r.registrationStatus) || e.publishingStatus === 'cancelled') return send(res,{ valid: false });
  return send(res,{ valid: true, eventName: c.eventName, title: c.title, organizer: c.organizer, issuedAt: c.issuedAt,
    ...(e.publicCertificateNames && { name: c.name }) });
}
export async function publicTicket(req,res) {
  const id = req.params.id;
  if (!publicId.test(id)) throw new ApiError(404,'Ticket not found.');
  const r = await Registration.findOne({ ticketToken: id }).select('event ticketCategory registrationId registrationStatus participantName checkedInAt certificate').lean();
  const e = r && await Event.findById(r.event).select('name venue startsAt endsAt publishingStatus landingPage.theme.primaryColor organizer.name').lean();
  if (!e) throw new ApiError(404,'Ticket not found.');
  const category = await TicketCategory.findOne({ event: e._id, _id: r.ticketCategory }).select('name').lean();
  const cancelled = e.publishingStatus === 'cancelled' || ['cancelled','revoked'].includes(r.registrationStatus);
  const c = r.certificate;
  const ticket = { registrationStatus: r.registrationStatus || 'confirmed', credential: scanCredential(id), name: r.participantName, registrationId: r.registrationId, eventName: e.name, category: category?.name,
    venue: e.venue, startsAt: e.startsAt, checkedInAt: r.checkedInAt, cancelled, color: e.landingPage?.theme?.primaryColor,
    certificateId: !cancelled && !c?.revokedAt ? c?.id : undefined };
  if (req.path.endsWith('/certificate.pdf') && !ticket.certificateId) throw new ApiError(404,'Certificate unavailable.');
  if (req.path.endsWith('.pdf')) return renderDocument(res,ticket,ticket.credential,req.path.endsWith('/certificate.pdf') ? c : null, req.app.locals.clientOrigin);
  return send(res,ticket);
}
