import assert from 'node:assert/strict';
import { randomBytes, randomUUID } from 'node:crypto';
import test from 'node:test';
import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';
import { createApp } from '../src/app.js';
import { connectDatabase } from '../src/config/database.js';
import { loadConfig } from '../src/config/env.js';
import { Event } from '../src/models/Event.js';
import { Organization } from '../src/models/Organization.js';
import { Registration } from '../src/models/Registration.js';
import { TicketCategory } from '../src/models/TicketCategory.js';

const uri = process.env.TEST_MONGODB_URI;
const origin = 'http://localhost:5173';
const password = 'test-password-for-eventflow';

test('organization lifecycle, cookie revocation, validation and tenant-scoped dashboard', { skip: !uri }, async (t) => {
  const suffix = randomBytes(5).toString('hex');
  const mongoUrl = new URL(uri);
  mongoUrl.pathname = '/eventflow_test_' + suffix;
  const config = loadConfig({ MONGODB_URI: mongoUrl.href, JWT_SECRET: randomBytes(32).toString('hex'), CLIENT_URL: origin });
  t.after(async () => {
    try {
      if (mongoose.connection.readyState === 1) await mongoose.connection.dropDatabase();
    } finally {
      await mongoose.disconnect();
    }
  });
  await connectDatabase(config.mongoUri);
  const { app } = createApp(config);
  const server = app.listen(0, '127.0.0.1');
  await new Promise((resolve, reject) => server.once('listening', resolve).once('error', reject));
  t.after(() => new Promise((resolve) => server.close(resolve)));
  const base = 'http://127.0.0.1:' + server.address().port + '/api';

  async function request(path, { method = 'GET', body, cookie, requestOrigin = origin, csrf = true } = {}) {
    const headers = { Origin: requestOrigin };
    if (csrf) headers['X-EventFlow-Request'] = '1';
    if (cookie) headers.Cookie = cookie;
    if (body && !(body instanceof FormData)) headers['Content-Type'] = 'application/json';
    const response = await fetch(base + path, { method, headers, body: body instanceof FormData ? body : JSON.stringify(body) });
    const payload = response.headers.get('content-type')?.startsWith('text/csv') ? await response.text() : await response.json();
    return { status: response.status, payload, cookie: response.headers.get('set-cookie'), headers: response.headers };
  }

  const profile = (name) => ({ name, email: name.toLowerCase() + '@example.test', phone: '+919876543210', password, description: 'Test profile' });
  const signup = (name) => request('/auth/signup', { method: 'POST', body: profile(name) });
  assert.equal((await request('/health')).status, 200);
  assert.equal((await request('/dashboard')).status, 401);
  assert.equal((await request('/auth/signup', { method: 'POST', body: profile('Blocked'), csrf: false })).status, 403);
  const wrongOrigin = await request('/auth/login', { method: 'POST', body: profile('Blocked'), requestOrigin: 'https://evil.example.test' });
  assert.equal(wrongOrigin.status, 403);
  assert.equal(wrongOrigin.headers.get('access-control-allow-origin'), null);
  const invalid = await request('/auth/signup', { method: 'POST', body: { ...profile('Invalid'), phone: '-' } });
  assert.equal(invalid.status, 400);
  assert.ok(invalid.payload.fields.phone);

  const multipart = new FormData();
  for (const [key, value] of Object.entries(profile('Orion'))) multipart.set(key, value);
  const first = await request('/auth/signup', { method: 'POST', body: multipart });
  const second = await signup('Vega');
  assert.equal(first.status, 201);
  assert.equal(second.status, 201);
  assert.equal(first.headers.get('access-control-allow-origin'), origin);
  assert.match(first.cookie, /HttpOnly/i);
  assert.match(first.cookie, /SameSite=Lax/i);
  assert.equal(first.payload.data.passwordHash, undefined);
  assert.equal((await signup('Orion')).status, 409);
  const firstCookie = first.cookie.split(';')[0];
  const secondCookie = second.cookie.split(';')[0];
  assert.deepEqual((await request('/dashboard', { cookie: firstCookie })).payload.data.totals, { events: 0, activeEvents: 0, registrations: 0 });

  const stored = await Organization.findById(first.payload.data.id).select('+passwordHash');
  assert.notEqual(stored.passwordHash, password);
  assert.equal(await bcrypt.compare(password, stored.passwordHash), true);
  assert.equal((await request('/auth/me', { cookie: firstCookie })).payload.data.email, 'orion@example.test');

  const now = Date.now();
  const day = 86400000;
  async function seed(organization, slug, from, to, publishingStatus) {
    const startsAt = new Date(now + day * from);
    const event = await Event.create({
      organization, name: slug, slug, mode: 'online', eventDate: startsAt, startsAt,
      endsAt: new Date(now + day * to), publishingStatus, maxCapacity: 6,
    });
    const ticketCategory = await TicketCategory.create({ event: event._id, name: 'General', capacity: 6 });
    await Registration.create({ event: event._id, ticketCategory: ticketCategory._id, registrationId: slug, participantName: slug });
    return event;
  }

  await seed(stored._id, 'orion-upcoming', 1, 2, 'published');
  await seed(stored._id, 'orion-past', -2, -1, 'published');
  await seed(second.payload.data.id, 'vega-private', 1, 2, 'draft');
  const dashboard = await request('/dashboard?organization=' + second.payload.data.id, { cookie: firstCookie });
  assert.equal(dashboard.status, 200);
  assert.deepEqual(dashboard.payload.data.totals, { events: 2, activeEvents: 1, registrations: 2 });
  assert.deepEqual(dashboard.payload.data.upcomingEvents.map((event) => event.slug), ['orion-upcoming']);
  assert.deepEqual(dashboard.payload.data.pastEvents.map((event) => event.slug), ['orion-past']);
  assert.deepEqual(dashboard.payload.data.recentRegistrations.map((entry) => entry.eventName).sort(), ['orion-past', 'orion-upcoming']);
  const secondDashboard = await request('/dashboard', { cookie: secondCookie });
  assert.deepEqual(secondDashboard.payload.data.totals, { events: 1, activeEvents: 0, registrations: 1 });

  const eventValues = {
    name: 'Orion workshop', description: 'A hands-on workshop', category: 'Technology',
    startsAt: new Date(now + day * 3).toISOString(), endsAt: new Date(now + day * 4).toISOString(),
    mode: 'offline', venue: 'Main auditorium', organizerName: 'Orion', contactEmail: 'orion@example.test',
  };
  const eventForm = new FormData();
  for (const [key, value] of Object.entries(eventValues)) eventForm.set(key, value);
  const created = await request('/events', { method: 'POST', cookie: firstCookie, body: eventForm });
  assert.equal(created.status, 201);
  assert.equal(created.payload.data.publishingStatus, 'draft');
  const eventPath = '/events/' + created.payload.data.id;
  const filtered = await request('/events?status=draft&q=workshop', { cookie: firstCookie });
  assert.deepEqual(filtered.payload.data.events.map((event) => event.id), [created.payload.data.id]);
  assert.equal((await request(eventPath, { cookie: secondCookie })).status, 404);
  assert.equal((await request(eventPath, { method: 'PATCH', cookie: secondCookie, body: eventValues })).status, 404);
  assert.equal((await request(eventPath + '/cancel', { method: 'POST', cookie: secondCookie })).status, 404);
  const updatedEvent = await request(eventPath, { method: 'PATCH', cookie: firstCookie, body: { ...eventValues, name: 'Updated Orion workshop' } });
  assert.equal(updatedEvent.status, 200);
  assert.equal(updatedEvent.payload.data.slug, created.payload.data.slug);
  assert.equal(updatedEvent.payload.data.name, 'Updated Orion workshop');
  const landingPath = eventPath + '/landing-page';
  const landing = {
    revision: 0, template: 'classic', heading: 'Welcome to Orion', description: 'Workshop landing page',
    highlights: ['Hands-on sessions'],
    theme: { primaryColor: '#2143ab', font: 'serif', surface: 'dark', heroAlignment: 'left' },
    sections: [
      { sectionId: 'venue', type: 'venue', heading: 'Venue', content: { address: 'Main auditorium' } },
      { sectionId: 'about', type: 'about', heading: 'The workshop', content: { body: 'Bring a laptop.' } },
    ],
  };
  assert.equal((await request(landingPath, { cookie: secondCookie })).status, 404);
  assert.equal((await request(landingPath, { method: 'PATCH', cookie: secondCookie, body: landing })).status, 404);
  const landingForm = new FormData();
  landingForm.set('configuration', JSON.stringify(landing));
  const savedLanding = await request(landingPath, { method: 'PATCH', cookie: firstCookie, body: landingForm });
  assert.equal(savedLanding.status, 200);
  assert.equal(savedLanding.payload.data.configuration.revision, 1);
  const reopened = await request(landingPath, { cookie: firstCookie });
  assert.deepEqual(reopened.payload.data.configuration.sections.map((section) => section.sectionId), ['venue', 'about']);
  assert.equal(reopened.payload.data.configuration.heading, landing.heading);
  assert.equal((await request(landingPath, { method: 'PATCH', cookie: firstCookie, body: landing })).status, 409);

  const formPath = eventPath + '/registration-form';
  const registrationForm = {
    revision: 0,
    fields: [
      { fieldId: 'diet', label: 'Dietary preference', type: 'dropdown', options: ['Vegetarian', 'Other'], required: false },
      { fieldId: 'email', label: 'Email address', type: 'email', options: [], required: true, participantProperty: 'email' },
    ],
  };
  const saveForm = (body, cookie = firstCookie) => request(formPath, { method: 'PATCH', cookie, body });
  assert.equal((await request(formPath, { cookie: secondCookie })).status, 404);
  assert.equal((await saveForm(registrationForm, secondCookie)).status, 404);
  assert.equal((await saveForm(registrationForm)).status, 200);
  assert.deepEqual((await request(formPath, { cookie: firstCookie })).payload.data.fields, registrationForm.fields);
  assert.equal((await saveForm(registrationForm)).status, 409);

  const ticketPath = eventPath + '/tickets';
  const publishingPath = eventPath + '/publishing';
  const publicPath = '/public/events/' + created.payload.data.slug;
  const manage = (path, method, body, cookie = firstCookie) => request(path, { method, body, cookie });
  const publish = (action, cookie) => manage(publishingPath, 'PATCH', { action }, cookie);
  assert.equal((await request(publicPath)).status, 404);
  assert.equal((await publish('publish')).status, 409);
  assert.equal((await manage(ticketPath, 'POST', { name: 'General', capacity: 10 }, secondCookie)).status, 404);
  assert.equal((await publish('publish', secondCookie)).status, 404);
  const ticket1 = await manage(ticketPath, 'POST', { name: 'General', capacity: 10 });
  assert.equal(ticket1.status, 201);
  const generalId = ticket1.payload.data.tickets[0].id;
  assert.equal((await manage(ticketPath, 'POST', { name: 'GENERAL', capacity: 7 })).status, 409);
  const ticket2 = await manage(ticketPath, 'POST', { name: 'VIP', capacity: 5 });
  assert.equal(ticket2.status, 201);
  const vipId = ticket2.payload.data.tickets.find(({ name }) => name === 'VIP').id;
  const edited = await manage(`${ticketPath}/${vipId}`, 'PATCH', { name: 'Student', description: 'College seats', capacity: 4 });
  assert.equal(edited.status, 200);
  assert.equal(edited.payload.data.tickets.find(({ id }) => id === vipId).name, 'Student');
  assert.equal((await manage(`${ticketPath}/${vipId}`, 'DELETE')).status, 200);
  const settingsPath = eventPath + '/registration-settings';
  const settings = { maxCapacity: 3, registrationStartsAt: new Date(now - day).toISOString(), registrationEndsAt: new Date(now + day).toISOString() };
  assert.equal((await manage(settingsPath, 'PATCH', settings)).status, 200);
  assert.deepEqual((await request(publishingPath, { cookie: firstCookie })).payload.data.checklist, {
    details: true, landing: true, form: true, tickets: true, settings: true,
  });
  assert.equal((await publish('publish')).status, 200);
  assert.equal((await publish('open-registration')).payload.data.registrationState, 'open');
  const publicEvent = await request(publicPath);
  assert.equal(publicEvent.status, 200);
  assert.equal(publicEvent.payload.data.tickets[0].remaining, 3);
  assert.equal(publicEvent.payload.data.configuration.revision, undefined);
  assert.equal(publicEvent.payload.data.fields[1].participantProperty, undefined);
  assert.equal((await request('/dashboard', { cookie: firstCookie })).payload.data.totals.activeEvents, 2);
  await Registration.insertMany([1, 2].map((entry) => ({
    event: created.payload.data.id, ticketCategory: generalId, registrationId: `phase3-${suffix}-${entry}`,
    participantName: entry === 1 ? '=Héloïse' : 'Sam', registeredAt: new Date(now - day * entry),
    fieldSnapshot: [{ fieldId: entry === 1 ? 'old-question' : 'new-question', label: 'Previous choices', type: 'checkbox', options: ['A,B', 'C'] }],
    responses: { [entry === 1 ? 'old-question' : 'new-question']: ['A,B', 'C'] },
  })));
  const participantsPath = eventPath + '/participants';
  const firstRegistration = `phase3-${suffix}-1`;
  const dateFilter = new Date(now - day).toISOString().slice(0, 10);
  const results = await request(`${participantsPath}?ticket=${generalId}&from=${dateFilter}&to=${dateFilter}&q=Héloïse&limit=1`, { cookie: firstCookie });
  assert.equal(results.status, 200);
  assert.equal(results.payload.data.total, 1);
  assert.equal(results.payload.data.participants[0].registrationId, firstRegistration);
  const nextPage = await request(`${participantsPath}?page=2&limit=1&sort=newest`, { cookie: firstCookie });
  assert.equal(nextPage.payload.data.total, 2);
  assert.equal(nextPage.payload.data.participants[0].name, 'Sam');
  const detail = await request(`${participantsPath}/${firstRegistration}`, { cookie: firstCookie });
  assert.deepEqual(detail.payload.data.answers, [{ fieldId: 'old-question', label: 'Previous choices', type: 'checkbox', value: ['A,B', 'C'] }]);
  assert.equal((await request(`${participantsPath}/orion-upcoming`, { cookie: firstCookie })).status, 404);
  const exported = await request(`${participantsPath}/export.csv?q=Héloïse`, { cookie: firstCookie });
  assert.equal(exported.status, 200);
  assert.match(exported.headers.get('content-disposition'), /-participants\.csv/);
  assert.match(exported.payload, /Previous choices \[old-question\]/);
  assert.match(exported.payload, /"'=Héloïse"/);
  assert.doesNotMatch(exported.payload, /new-question|Sam/);
  const exportAll = await request(`${participantsPath}/export.csv`, { cookie: firstCookie });
  assert.match(exportAll.payload, /old-question/);
  assert.match(exportAll.payload, /new-question/);
  for (const path of [participantsPath, `${participantsPath}/${firstRegistration}`, `${participantsPath}/export.csv`, `${eventPath}/analytics`]) {
    assert.equal((await request(path, { cookie: secondCookie })).status, 404);
  }
  const overview = await request(`${eventPath}/analytics`, { cookie: firstCookie });
  assert.deepEqual(overview.payload.data.totals, { registrations: 2, capacity: 3, remaining: 1, utilization: 66.7 });
  assert.equal(overview.payload.data.byTicket[0].count, 2);
  assert.equal(overview.payload.data.trend.reduce((total, { count }) => total + count, 0), 2);
  assert.equal((await request(publicPath)).payload.data.tickets[0].remaining, 1);
  assert.equal((await manage(`${ticketPath}/${generalId}`, 'PATCH', { name: 'General', capacity: 1 })).status, 409);
  assert.equal((await manage(settingsPath, 'PATCH', { ...settings, maxCapacity: 1 })).status, 409);
  assert.equal((await manage(`${ticketPath}/${generalId}`, 'DELETE')).status, 409);
  assert.equal((await manage(`${ticketPath}/${generalId}`, 'PATCH', { active: false })).status, 200);
  assert.equal((await request(publicPath)).payload.data.registration.state, 'sold-out');
  assert.equal((await publish('close-registration')).status, 200);
  assert.equal((await request(publicPath)).payload.data.registration.state, 'closed');
  assert.equal((await publish('unpublish')).status, 200);
  assert.equal((await request(publicPath)).status, 404);
  assert.equal((await request('/dashboard', { cookie: firstCookie })).payload.data.totals.activeEvents, 1);
  assert.equal((await manage(`${ticketPath}/${generalId}`, 'PATCH', { active: true })).status, 200);
  assert.equal((await publish('publish')).status, 200);

  const topology = await mongoose.connection.db.admin().command({ hello: 1 });
  await t.test('public registration reserves the final seat exactly once and returns the same receipt on retry', {
    skip: !(topology.setName || topology.msg === 'isdbgrid') && 'MongoDB transactions require a replica set or sharded cluster.',
  }, async () => {
    const endpoint = publicPath + '/registrations';
    const makeBody = () => ({ ticketId: generalId, formToken: publicEvent.payload.data.formToken,
      requestKey: randomUUID(), responses: { email: 'Attendee@example.test', diet: 'Vegetarian' } });
    const submit = (body, csrf = true) => request(endpoint, { method: 'POST', body, csrf });
    const firstEntry = makeBody();
    assert.equal((await submit(firstEntry, false)).status, 403);
    assert.equal((await submit(firstEntry)).status, 409);
    assert.equal((await publish('open-registration')).status, 200);
    assert.equal((await submit({ ...firstEntry, formToken: '0'.repeat(64) })).status, 409);
    assert.equal((await submit({ ...firstEntry, responses: { email: 'invalid' } })).status, 400);
    const secondEntry = makeBody();
    const outcomes = await Promise.all([submit(firstEntry), submit(secondEntry)]);
    assert.deepEqual(outcomes.map(({ status }) => status).sort(), [201, 409]);
    const successIndex = outcomes.findIndex(({ status }) => status === 201);
    const receipt = outcomes[successIndex].payload.data;
    const winner = [firstEntry, secondEntry][successIndex];
    const retry = await submit(winner);
    assert.equal(retry.status, 200);
    assert.equal(retry.payload.data.registrationId, receipt.registrationId);
    assert.equal(receipt.confirmationStatus, 'unavailable');
    assert.equal(receipt.participantEmail, undefined);
    assert.equal((await submit({ ...winner, responses: { email: 'changed@example.test' } })).status, 409);
    const entry = await Registration.findOne({ registrationId: receipt.registrationId });
    assert.equal(entry.participantEmail, 'attendee@example.test');
    assert.equal(entry.responses.get('diet'), 'Vegetarian');
    assert.equal(entry.fieldSnapshot[0].label, 'Dietary preference');
    assert.equal(await Registration.countDocuments({ event: created.payload.data.id }), 3);
    assert.equal((await Event.findById(created.payload.data.id)).registrationCount, 3);
    assert.equal((await TicketCategory.findById(generalId)).registrationCount, 3);
    assert.equal((await request(publicPath)).payload.data.registration.state, 'sold-out');
  });

  await t.test('private attendance, concurrent admission, certificate history and privacy', {
    skip: !(topology.setName || topology.msg === 'isdbgrid'),
  }, async () => {
    const path = eventPath + '/attendance';
    const write = (suffix, body) => manage(path + suffix, 'POST', body);
    const scan = credential => write('/check-in', { credential });
    for (const suffix of ['', '/export.csv']) {
      assert.equal((await request(path + suffix)).status, 401);
      assert.equal((await request(path + suffix, { cookie: secondCookie })).status, 404);
    }
    assert.equal((await manage(path + '/tickets/' + firstRegistration,'POST',{}, secondCookie)).status,404);
    const link = await write('/tickets/' + firstRegistration, {});
    assert.equal(link.status,200);
    assert.equal((await write('/tickets/' + firstRegistration, {})).payload.data.path,link.payload.data.path);
    const ticket = await request(link.payload.data.path.replace('/ticket/', '/public/tickets/'));
    const credential = ticket.payload.data.credential;
    assert.match(credential,/^[0-9a-f]{64}$/);
    assert.ok(!link.payload.data.path.includes(credential));
    assert.equal((await request('/public/tickets/' + credential)).status,404);
    assert.equal(ticket.payload.data.participantEmail,undefined);
    assert.equal((await scan(credential)).status,409);
    const settings = { attendanceEnabled:true, certificatesEnabled:true, checkInStartsAt:new Date(Date.now()-60000), checkInEndsAt:new Date(Date.now()+60000) };
    assert.equal((await manage(path + '/settings','PATCH',settings)).status,200);
    assert.equal((await scan('invalid')).status,404);
    const scans = await Promise.all([scan(firstRegistration),scan(credential)]);
    assert.deepEqual(scans.map(r => r.payload.data.duplicate).sort(),[false,true]);
    assert.equal(scans[0].payload.data.checkedInAt,scans[1].payload.data.checkedInAt);
    const csv = await request(path + '/export.csv?status=attended',{cookie:firstCookie});
    assert.ok(csv.payload.includes(firstRegistration));
    const issue = () => write('/certificates',{registrationId:firstRegistration});
    assert.equal((await issue()).status,409);
    await Event.updateOne({_id:created.payload.data.id},{$set:{startsAt:new Date(Date.now()-day),endsAt:new Date(Date.now()-60000)}});
    const attempts = await Promise.all([issue(),issue()]);
    assert.deepEqual(attempts.map(r => r.payload.data.issued).sort(),[0,1]);
    const centre = await request(path,{cookie:firstCookie});
    const id = centre.payload.data.people.find(r => r.registrationId === firstRegistration).certificateId;
    const verification = await request('/public/certificates/'+id);
    assert.equal(verification.payload.data.valid,true);
    assert.equal(verification.payload.data.name,undefined);
    const pdfUrl = base + link.payload.data.path.replace('/ticket/', '/public/tickets/') + '/certificate.pdf';
    const pdf = await fetch(pdfUrl);
    assert.equal(pdf.status,200);
    assert.match(Buffer.from(await pdf.arrayBuffer()).subarray(0,5).toString(),/^%PDF-/);
    assert.equal((await write('/certificates/'+id+'/revoke',{reason:'Issued in error'})).status,200);
    assert.deepEqual((await request('/public/certificates/'+id)).payload.data,{valid:false});
    assert.equal((await issue()).payload.data.issued,0);
    assert.equal((await fetch(pdfUrl)).status,404);
  });

  const cancelled = await request(eventPath + '/cancel', { method: 'POST', cookie: firstCookie });
  assert.equal(cancelled.payload.data.publishingStatus, 'cancelled');
  assert.equal((await request(publicPath)).status, 404);
  assert.equal((await request(`${participantsPath}/${firstRegistration}`, { cookie: firstCookie })).status, 200);
  if (topology.setName || topology.msg === 'isdbgrid') {
    const blocked = await request(`${publicPath}/registrations`, { method: 'POST', body: {
      ticketId: generalId, formToken: publicEvent.payload.data.formToken, requestKey: randomUUID(), responses: { email: 'cancelled@example.test' },
    } });
    assert.equal(blocked.status, 404);
  }
  assert.equal((await request(eventPath, { method: 'PATCH', cookie: firstCookie, body: eventValues })).status, 409);
  assert.equal((await saveForm({ ...registrationForm, revision: 1 })).status, 409);

  const edit = { name: 'Updated Orion', phone: '+919876543211', description: 'New profile' };
  assert.equal((await request('/organization/profile', { cookie: firstCookie, method: 'PATCH', body: { ...edit, organization: second.payload.data.id } })).status, 400);
  const updated = await request('/organization/profile', { cookie: firstCookie, method: 'PATCH', body: edit });
  assert.equal(updated.status, 200);
  assert.equal(updated.payload.data.name, edit.name);
  assert.equal((await request('/auth/me', { cookie: secondCookie })).payload.data.name, 'Vega');

  const missing = await request('/auth/login', { method: 'POST', body: { email: 'unknown@example.test', password } });
  const wrong = await request('/auth/login', { method: 'POST', body: { email: 'orion@example.test', password: 'wrong' } });
  assert.equal(missing.status, 401);
  assert.deepEqual(wrong.payload, missing.payload);
  assert.equal((await request('/auth/logout', { method: 'POST', cookie: firstCookie })).status, 200);
  assert.equal((await request('/auth/me', { cookie: firstCookie })).status, 401);
  const login = await request('/auth/login', { method: 'POST', body: { email: 'orion@example.test', password } });
  assert.equal(login.status, 200);
  assert.equal((await request('/auth/me', { cookie: login.cookie.split(';')[0] })).status, 200);
});
