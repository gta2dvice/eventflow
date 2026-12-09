import { randomUUID } from 'node:crypto';
import jwt from 'jsonwebtoken';
import { Session } from '../models/Session.js';

const lifetime = 60 * 60 * 12;
const issuer = 'eventflow';
const audience = 'eventflow-organization';

export function createSessionService(config) {
  const cookieName = config.production ? '__Host-eventflow_session' : 'eventflow_session';
  const cookieOptions = { httpOnly: true, secure: config.production, sameSite: config.sameSite, path: '/' };
  const claims = (req) => {
    try {
      return jwt.verify(req.cookies[cookieName], config.jwtSecret, { algorithms: ['HS256'], issuer, audience });
    } catch {
      return null;
    }
  };
  const sessionFilter = (token) => ({ tokenId: token.jti, organization: token.sub });

  return {
    async start(req, res, organizationId) {
      const prior = claims(req);
      if (prior) await Session.deleteOne(sessionFilter(prior));
      const tokenId = randomUUID();
      const token = jwt.sign({}, config.jwtSecret, {
        algorithm: 'HS256', issuer, audience, subject: String(organizationId), jwtid: tokenId, expiresIn: lifetime,
      });
      await Session.create({ tokenId, organization: organizationId, expiresAt: new Date(Date.now() + lifetime * 1000) });
      res.cookie(cookieName, token, { ...cookieOptions, maxAge: lifetime * 1000 });
    },
    async organizationId(req) {
      const token = claims(req);
      if (!token) return null;
      const active = await Session.exists({ ...sessionFilter(token), expiresAt: { $gt: new Date() } });
      return active ? token.sub : null;
    },
    async end(req, res) {
      const token = claims(req);
      if (token) await Session.deleteOne(sessionFilter(token));
      res.clearCookie(cookieName, cookieOptions);
    },
  };
}
