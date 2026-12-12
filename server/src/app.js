import express from 'express';
import cookieParser from 'cookie-parser';
import cors from 'cors';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { protectWrites } from './middleware/csrf.js';
import { handleError } from './middleware/errors.js';
import { securityHeaders } from './middleware/securityHeaders.js';
import { apiRoutes } from './routes/index.js';
import { createSessionService } from './services/sessions.js';
import { createMediaService } from './services/media.js';
import { createEmailService } from './services/email.js';
import { ApiError } from './utils/http.js';

export function createApp(config) {
  const app = express();
  app.locals.demoMode = config.demoMode;
  app.locals.clientOrigin = config.clientOrigin;
  const services = {
    demoMode: config.demoMode,
    sessions: createSessionService(config),
    media: createMediaService(config.cloudinary),
    email: createEmailService({ ...config.smtp, clientOrigin: config.clientOrigin }),
  };
  app.disable('x-powered-by');
  app.set('trust proxy', config.trustProxy);
  app.use(securityHeaders(config.production));

  app.use('/api',
    (_req, res, next) => { res.set('Cache-Control', 'no-store'); next(); },
    cors({
      origin: (origin, cb) => cb(null, origin === config.clientOrigin),
      credentials: true,
      methods: ['GET', 'HEAD', 'POST', 'PATCH', 'DELETE', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'X-EventFlow-Request'],
    }),
    protectWrites(config.clientOrigin),
    express.json({ limit: '32kb' }),
    cookieParser(),
    apiRoutes(services),
    (_req, _res, next) => next(new ApiError(404, 'API endpoint not found.')),
  );

  const dist = fileURLToPath(new URL('../../client/dist/', import.meta.url));
  const index = fileURLToPath(new URL('../../client/dist/index.html', import.meta.url));
  if (existsSync(index)) {
    app.use(express.static(dist));
    app.get('/{*path}', (_req, res) => res.sendFile(index));
  }

  app.use((_req, _res, next) => next(new ApiError(404, 'Page not found.')));
  app.use(handleError);
  return { app, services };
}
