import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import mongoose from 'mongoose';
import { dashboard } from '../controllers/dashboard.js';
import { eventController } from '../controllers/events.js';
import { landingPageController } from '../controllers/landingPage.js';
import { organizationController } from '../controllers/organization.js';
import { registrationFormController } from '../controllers/registrationForm.js';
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

  router.get('/health', (_req, res) => {
    if (mongoose.connection.readyState !== 1) throw new ApiError(503, 'Database is unavailable.');
    return send(res, { status: 'ok' });
  });
  router.get('/capabilities', (_req, res) => send(res, { logoUpload: services.media.enabled }));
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
  router.get('/events/:eventId/landing-page', signedIn, landingPage.current);
  router.patch('/events/:eventId/landing-page', signedIn, eventWrites, landingPageUpload, landingPage.update);
  router.get('/events/:eventId/registration-form', signedIn, registrationFormController.current);
  router.patch('/events/:eventId/registration-form', signedIn, eventWrites, registrationFormController.update);
  return router;
}
