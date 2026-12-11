import { Router } from 'express';
import * as attendance from '../controllers/attendance.js';
import { rateLimit } from 'express-rate-limit';
import mongoose from 'mongoose';
import { dashboard } from '../controllers/dashboard.js';
import { eventController } from '../controllers/events.js';
import { eventParticipantsController } from '../controllers/eventParticipants.js';
import { landingPageController } from '../controllers/landingPage.js';
import { organizationController } from '../controllers/organization.js';
import { registrationFormController } from '../controllers/registrationForm.js';
import { publishingController } from '../controllers/publishing.js';
import { participantRegistrationController } from '../controllers/participantRegistration.js';
import { ticketsController } from '../controllers/tickets.js';
import { requireOrganization } from '../middleware/auth.js';
import { eventImageUpload, landingPageUpload, logoUpload } from '../middleware/upload.js';
import { ApiError, send } from '../utils/http.js';

function limit(max, message) {
  return rateLimit({
    windowMs: 15 * 60 * 1000, limit: max, standardHeaders: 'draft-8', legacyHeaders: false,
    handler(_req, _res, next) { next(new ApiError(429, message)); },
  });
}

export function apiRoutes(services) {
  const router = Router();
  const organization = organizationController(services);
  const events = eventController(services);
  const landingPage = landingPageController(services);
  const eventWrites = limit(80, 'Too many event changes. Try again in 15 minutes.');
  const signedIn = requireOrganization(services.sessions);

  if (services.demoMode) router.use('/demo', signedIn, eventWrites, async (req, res, next) => {
    try { const { demoRouter } = await import('./localDemo.js'); return demoRouter(req, res, next); }
    catch (error) { next(error); }
  });
  router.get('/health', (_req, res) => {
    if (mongoose.connection.readyState !== 1) throw new ApiError(503, 'Database is unavailable.');
    return send(res, { status: 'ok' });
  });
  router.get('/capabilities', (_req, res) => send(res, { logoUpload: services.media.enabled, ...(services.demoMode && { demoMode: true }) }));
  router.get('/public/events/:slug', publishingController.publicEvent);
  router.post('/public/events/:slug/registrations', limit(30, 'Too many registration attempts. Try again in 15 minutes.'), participantRegistrationController(services));
  router.post('/auth/signup', limit(10, 'Too many sign-up attempts. Try again in 15 minutes.'), logoUpload, organization.signUp);
  router.post('/auth/login', limit(35, 'Too many sign-in attempts. Try again in 15 minutes.'), organization.login);
  router.post('/auth/logout', organization.logout);
  router.get('/auth/me', signedIn, organization.current);
  router.patch('/organization/profile', signedIn, limit(30, 'Too many profile updates. Try again later.'), logoUpload, organization.update);
  router.get('/dashboard', signedIn, dashboard);
  router.get('/events', signedIn, events.list);
  router.post('/events', signedIn, eventWrites, eventImageUpload, events.create);
  router.get('/events/:eventId', signedIn, events.current);
  router.patch('/events/:eventId', signedIn, eventWrites, eventImageUpload, events.update);
  router.post('/events/:eventId/cancel', signedIn, eventWrites, events.cancel);
  router.get('/events/:eventId/analytics', signedIn, eventParticipantsController.analytics);
  router.get('/events/:eventId/participants', signedIn, eventParticipantsController.list);
  router.get('/events/:eventId/participants/export.csv', signedIn, eventParticipantsController.exportCsv);
  router.get('/events/:eventId/participants/:registrationId', signedIn, eventParticipantsController.details);
  router.get('/events/:eventId/landing-page', signedIn, landingPage.current);
  router.patch('/events/:eventId/landing-page', signedIn, eventWrites, landingPageUpload, landingPage.update);
  router.get('/events/:eventId/registration-form', signedIn, registrationFormController.current);
  router.patch('/events/:eventId/registration-form', signedIn, eventWrites, registrationFormController.update);
  router.get('/events/:eventId/tickets', signedIn, ticketsController.current);
  router.post('/events/:eventId/tickets', signedIn, eventWrites, ticketsController.create);
  router.patch('/events/:eventId/tickets/:ticketId', signedIn, eventWrites, ticketsController.update);
  router.delete('/events/:eventId/tickets/:ticketId', signedIn, eventWrites, ticketsController.remove);
  router.patch('/events/:eventId/registration-settings', signedIn, eventWrites, ticketsController.settings);
  router.get('/events/:eventId/publishing', signedIn, publishingController.current);
  router.patch('/events/:eventId/publishing', signedIn, eventWrites, publishingController.update);
  const scans = limit(1200, 'Too many attendance requests. Try again later.');
  const documents = limit(300, 'Too many document requests. Try again later.');
  router.get('/public/tickets/:id', documents, attendance.publicTicket);
  router.get('/public/tickets/:id/ticket.pdf', documents, attendance.publicTicket);
  router.get('/public/tickets/:id/certificate.pdf', documents, attendance.publicTicket);
  router.get('/public/certificates/:id', documents, attendance.verify);
  router.get('/events/:eventId/attendance', signedIn, attendance.centre);
  router.get('/events/:eventId/attendance/export.csv', signedIn, attendance.centre);
  router.patch('/events/:eventId/attendance/settings', signedIn, eventWrites, attendance.settings);
  router.post('/events/:eventId/attendance/check-in', signedIn, scans, attendance.admit);
  router.post('/events/:eventId/attendance/tickets/:id', signedIn, scans, attendance.ticketLink);
  router.get('/events/:eventId/attendance/certificate-preview.pdf', signedIn, attendance.preview);
  router.post('/events/:eventId/attendance/certificates', signedIn, eventWrites, attendance.issue);
  router.post('/events/:eventId/attendance/certificates/:id/revoke', signedIn, eventWrites, attendance.revoke);
  return router;
}
