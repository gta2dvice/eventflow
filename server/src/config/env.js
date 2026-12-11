import dotenv from 'dotenv';
import { fileURLToPath } from 'node:url';

export const serverEnvPath = fileURLToPath(new URL('../../.env', import.meta.url));
const hasProcessMongoUri = Object.hasOwn(process.env, 'MONGODB_URI');
const dotenvResult = dotenv.config({ path: serverEnvPath, quiet: true });
export const mongoUriSource = hasProcessMongoUri ? 'process environment'
  : Object.hasOwn(dotenvResult.parsed ?? {}, 'MONGODB_URI') ? 'server/.env' : 'unset';

export function loadMongoUri(env = process.env) {
  const uri = env.MONGODB_URI?.trim();
  if (!uri || !/^mongodb(\+srv)?:\/\//.test(uri)) {
    throw new Error('Set MONGODB_URI to a MongoDB connection string in server/.env.');
  }
  return uri;
}

export function loadConfig(env = process.env) {
  const production = env.NODE_ENV === 'production';
  const clientUrl = env.CLIENT_URL || 'http://localhost:5173';
  let clientOrigin;
  try {
    const url = new URL(clientUrl);
    if (!['https:', 'http:'].includes(url.protocol) || url.href !== url.origin + '/') throw new Error();
    if (production && url.protocol !== 'https:') throw new Error();
    clientOrigin = url.origin;
  } catch {
    throw new Error('CLIENT_URL must be a single frontend origin (HTTPS in production).');
  }

  const mongoUri = loadMongoUri(env);
  if (!env.JWT_SECRET || Buffer.byteLength(env.JWT_SECRET.trim()) < 32) {
    throw new Error('Set JWT_SECRET to at least 32 bytes of random secret material in server/.env.');
  }

  const port = Number(env.PORT || 5000);
  const trustProxy = Number(env.TRUST_PROXY || 0);
  const sameSite = env.COOKIE_SAME_SITE || 'lax';
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('PORT must be a valid port number.');
  if (!Number.isInteger(trustProxy) || trustProxy < 0) throw new Error('TRUST_PROXY must be a nonnegative hop count.');
  if (!['lax', 'strict', 'none'].includes(sameSite) || (!production && sameSite === 'none')) {
    throw new Error('COOKIE_SAME_SITE must be lax or strict, or none with production HTTPS.');
  }

  const demoMode = env.ENABLE_DEMO_MODE === 'true';
  if (demoMode && (env.NODE_ENV !== 'development' ||
      !/^mongodb:\/\/(?:localhost|127\.0\.0\.1)(?::\d+)?\/eventflow_demo(?:\?replicaSet=[a-zA-Z0-9_-]+)?$/.test(mongoUri) ||
      !['localhost','127.0.0.1'].includes(new URL(clientOrigin).hostname))) {
    throw new Error('Demo Mode requires development, a loopback client and a dedicated local eventflow_demo database.');
  }
  return {
    demoMode, production, clientOrigin, mongoUri, port, trustProxy, sameSite, jwtSecret: env.JWT_SECRET,
    cloudinary: {
      cloud_name: demoMode ? undefined : env.CLOUDINARY_CLOUD_NAME,
      api_key: env.CLOUDINARY_API_KEY,
      api_secret: env.CLOUDINARY_API_SECRET,
    },
    smtp: {
      host: demoMode ? undefined : env.SMTP_HOST, port: Number(env.SMTP_PORT || 587),
      user: env.SMTP_USER, password: env.SMTP_PASS, from: env.EMAIL_FROM,
    },
  };
}
