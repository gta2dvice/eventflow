import { createHash, randomBytes } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import bcrypt from 'bcryptjs';
import mongoose, { Types } from 'mongoose';
import { newLandingSection } from '../../shared/landingPage.mjs';
import { connectDatabase } from '../src/config/database.js';
import { loadMongoUri } from '../src/config/env.js';
import { newTicket } from '../src/services/ticketCredentials.js';
import { Event } from '../src/models/Event.js';
import { Organization } from '../src/models/Organization.js';
import { Registration } from '../src/models/Registration.js';
import { TicketCategory } from '../src/models/TicketCategory.js';

const email = 'technova-demo@eventflow.example';
const slug = 'technova-2027-demo';
const objectId = (kind) => new Types.ObjectId(createHash('sha256').update(`eventflow:demo:technova:2027:${kind}`).digest('hex').slice(0, 24));
const organizationId = objectId('organization');
const eventId = objectId('event');

function question(fieldId, label, type, options = [], participantProperty) {
  return { fieldId, label, type, options, required: true, participantProperty };
}

const fields = [
  question('name', 'Full name', 'short-text', [], 'name'), question('email', 'Email address', 'email', [], 'email'),
  question('phone', 'Phone number', 'phone', [], 'phone'), question('bio', 'Why are you attending?', 'long-text'),
  question('years', 'Years of experience', 'number'), question('track', 'Preferred track', 'dropdown', ['Engineering', 'Design']),
  question('format', 'Preferred format', 'radio', ['Talks', 'Workshops']),
  question('interests', 'Topics of interest', 'checkbox', ['Web', 'AI', 'Cloud']), question('arrival', 'Arrival date', 'date'),
];
const tickets = ['General', 'Student', 'VIP'].map((name, i) => ({ _id: objectId(`ticket:${name}`), event: eventId,
  name, description: `${name} admission`, capacity: [35, 20, 10][i], registrationCount: [7, 7, 6][i] }));
const startsAt = new Date('2027-11-20T03:30:00Z');
const endsAt = new Date('2027-11-20T12:30:00Z');

function section(type, content) {
  return { ...newLandingSection(type, `demo-${type}`), content };
}

const landingPage = {
  revision: 1, template: 'classic', heading: 'TechNova 2027', description: 'A fictional conference for engineers, founders and designers.',
  highlights: ['Hands-on labs', 'Product demos', 'Community talks'],
  theme: { primaryColor: '#4338ca', font: 'system', surface: 'light', heroAlignment: 'center' },
  sections: [
    section('about', { body: 'A full day of learning, collaboration and product demonstrations.' }),
    section('schedule', { items: [{ time: '09:00', title: 'Keynote', description: 'Building reliable applications' }] }),
    section('speakers', { items: [{ name: 'Avery Demo', role: 'Fictional staff engineer', bio: 'Leads the opening workshop.' }] }),
    section('sponsors', { items: [{ name: 'Example Labs', description: 'Fictional community sponsor.' }] }),
    section('venue', { name: 'Nova Convention Center', address: 'Bengaluru, India' }),
    section('faq', { items: [{ question: 'Is admission free?', answer: 'Yes. Select a ticket category to reserve a seat.' }] }),
    section('contact', { name: 'TechNova Demo Team', email, details: 'Fictional event contact.' }),
  ],
};

function latestForDemo(now) { return Math.min(now - 86400000, startsAt.getTime()); }

export function buildDemoData(now = Date.now()) {
  const event = { _id: eventId, organization: organizationId, slug, name: 'TechNova 2027', description: landingPage.description,
    category: 'Technology', startsAt, endsAt, eventDate: startsAt, timeZone: 'Asia/Kolkata', mode: 'offline',
    venue: 'Nova Convention Center, Bengaluru', organizer: { name: 'TechNova Demo' }, contact: { email },
    attendanceEnabled: true, checkInStartsAt: new Date(latestForDemo(now)), certificatesEnabled: true,
    landingPage, registrationFields: fields, registrationFormRevision: 1, registrationCount: 20, maxCapacity: 60,
    registrationStartsAt: new Date('2026-01-01T00:00:00Z'), registrationEndsAt: startsAt,
    publishingStatus: 'published', registrationStatus: 'open' };
  const latest = Math.min(now, startsAt.getTime());
  const participants = Array.from({ length: 20 }, (_, i) => {
    const number = String(i + 1).padStart(2, '0');
    const participantName = `TechNova Guest ${number}`;
    const participantEmail = `guest${number}@eventflow.example`;
    const participantPhone = `+9100000000${number}`;
    return {
      _id: objectId(`participant:${number}`), event: eventId, ticketCategory: tickets[i % tickets.length]._id,
      ...newTicket(), ...(i < 4 && { checkedInAt: new Date(latest - i * 60000), checkedInBy: organizationId }),
      registrationId: `EF-TECHNOVA-2027-${number}`, participantName, participantEmail, participantPhone,
      registeredAt: new Date(latest - (i + 1) * 86400000), confirmationStatus: 'not-requested', fieldSnapshot: fields,
      responses: { name: participantName, email: participantEmail, phone: participantPhone, bio: 'Explore new ideas.',
        years: i % 8, track: i % 2 ? 'Design' : 'Engineering', format: 'Workshops', interests: ['Web', 'Cloud'], arrival: '2027-11-20' },
    };
  });
  return { event, tickets, participants };
}

async function seedCompletedWorkshop(session) {
  const id = objectId('completed-workshop');
  const workshopSlug = 'technova-demo-completed-workshop';
  const existing = await Event.findOne({ $or: [{ _id: id }, { slug: workshopSlug }] }).session(session);
  if (existing) {
    if (!existing._id.equals(id) || !existing.organization.equals(organizationId) || existing.slug !== workshopSlug)
      throw new Error('Demo identifiers are already in use.');
    return;
  }
  const endsAt = new Date(Date.now() - 86400000);
  const startsAt = new Date(+endsAt - 3600000);
  const name = 'TechNova · Completed workshop';
  await Event.create([{ _id:id, slug:workshopSlug, organization:organizationId, name, eventDate:startsAt, startsAt, endsAt,
    mode:'offline', venue:'Demo auditorium', publishingStatus:'published', registrationStatus:'closed',
    attendanceEnabled:true, certificatesEnabled:true, registrationCount:1, maxCapacity:5 }], {session});
  const [category] = await TicketCategory.create([{ event:id, name:'Workshop', capacity:5, registrationCount:1 }], {session});
  await Registration.create([{ event:id, ticketCategory:category._id, registrationId:'EF-TECHNOVA-WORKSHOP-01',
    ...newTicket(), participantName:'Avery Demo', checkedInAt:startsAt, checkedInBy:organizationId,
    registeredAt:new Date(+startsAt - 86400000), confirmationStatus:'not-requested',
    certificate:{ id:randomBytes(32).toString('hex'), name:'Avery Demo', eventName:name, eventDate:endsAt,
      organizer:'TechNova Demo', title:'Workshop attendance', issuedAt:endsAt, color:'#4338ca' } }], {session});
}

async function main() {
  if (process.env.NODE_ENV === 'production') throw new Error('The demo seed is available in development only.');
  const password = process.env.EVENTFLOW_DEMO_PASSWORD;
  if (!password || password.length < 12 || Buffer.byteLength(password) > 72) {
    throw new Error('Set EVENTFLOW_DEMO_PASSWORD to a demo-only password of at least 12 characters and at most 72 bytes.');
  }
  await connectDatabase(loadMongoUri());
  const passwordHash = await bcrypt.hash(password, 12);
  const created = await mongoose.connection.transaction(async (session) => {
    const org = await Organization.findOne({ $or: [{ _id: organizationId }, { email }] }).select('+passwordHash').session(session);
    const event = await Event.findOne({ $or: [{ _id: eventId }, { slug }] }).session(session);
    if (org || event) {
      if (String(org?._id) !== String(organizationId) || org.email !== email || String(event?._id) !== String(eventId) ||
          event.slug !== slug || String(event.organization) !== String(organizationId)) {
        throw new Error('Demo identifiers are already in use. Existing records were left intact.');
      }
      if (!await bcrypt.compare(password, org.passwordHash)) throw new Error('Use the original demo password. The seed never resets it.');
      await seedCompletedWorkshop(session);
      return false;
    }

    await Organization.create([{ _id: organizationId, name: 'TechNova Demo', email, phone: '+910000000001', passwordHash }], { session });
    const data = buildDemoData();
    await Event.create([data.event], { session });
    await TicketCategory.insertMany(data.tickets, { session });
    await Registration.insertMany(data.participants, { session });
    await seedCompletedWorkshop(session);
    return true;
  });
  console.log(created ? 'Seeded TechNova 2027 and 20 fictional registrations.' : 'TechNova 2027 is already seeded.');
  console.log(`Demo login: ${email}\nPublic page: /event/${slug}`);
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  await main().catch((error) => {
    const safeMessage = /^(The demo seed|Set EVENTFLOW|Demo identifiers|Use the original)/.test(error.message);
    console.error(safeMessage ? error.message : `Demo seed failed (${error.code ?? error.name}). Check MongoDB transaction support and permissions.`);
    process.exitCode = 1;
  }).finally(() => mongoose.disconnect());
}
