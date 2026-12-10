import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';

import { IncomingMessage, ServerResponse } from 'node:http';
import { Duplex } from 'node:stream';
import test from 'node:test';
import { createApp } from '../src/app.js';
import { loadConfig } from '../src/config/env.js';

async function request(app, url, { method = 'GET', headers = {}, body = '' } = {}) {
  const socket = new Duplex({ read() {}, write(_chunk, _encoding, callback) { callback(); } });
  Object.defineProperty(socket, 'remoteAddress', { value: '127.0.0.1' });
  const req = new IncomingMessage(socket);
  req.method = method;
  req.url = '/api' + url;
  req.headers = Object.fromEntries(Object.entries(headers).map(([name, value]) => [name.toLowerCase(), value]));
  if (body) {
    req.headers['content-length'] = String(Buffer.byteLength(body));
    req.push(body);
  }
  req.push(null);

  const res = new ServerResponse(req);
  return new Promise((resolve) => {
    res.end = (chunk) => {
      socket.destroy();
      resolve({ status: res.statusCode, headers: res.getHeaders(), data: JSON.parse(Buffer.from(chunk).toString()) });
      return res;
    };
    app(req, res);
  });
}

test('HTTP middleware handles security headers, validation and unavailable services', { timeout: 5000 }, async () => {
  const origin = 'http://localhost:5173';
  const config = loadConfig({
    MONGODB_URI: 'mongodb://127.0.0.1/eventflow_test',
    JWT_SECRET: randomBytes(32).toString('hex'),
    CLIENT_URL: origin,
  });
  const { app, services } = createApp(config);
  const protectedHeaders = { Origin: origin, 'X-EventFlow-Request': '1', 'Content-Type': 'application/json' };

  const capabilities = await request(app, '/capabilities');
  assert.equal(capabilities.status, 200);
  assert.match(capabilities.headers['content-security-policy'], /frame-ancestors 'none'/);
  assert.equal(capabilities.headers['cache-control'], 'no-store');
  assert.deepEqual(capabilities.data.data, { logoUpload: false });

  assert.equal((await request(app, '/health')).status, 503);
  assert.equal((await request(app, '/dashboard')).status, 401);
  for (const route of ['landing-page', 'registration-form']) {
    const builder = '/events/000000000000000000000000/' + route;
    assert.equal((await request(app, builder)).status, 401);
    assert.equal((await request(app, builder, { method: 'PATCH' })).status, 403);
    assert.equal((await request(app, builder, { method: 'PATCH', headers: protectedHeaders, body: '{}' })).status, 401);
  }
  const phaseThree = '/events/000000000000000000000000';
  for (const route of ['analytics', 'participants', 'participants/EF-example', 'participants/export.csv']) {
    assert.equal((await request(app, `${phaseThree}/${route}`)).status, 401);
  }
  for (const [method, route] of [['GET', 'tickets'], ['POST', 'tickets'], ['PATCH', 'tickets/000000000000000000000001'],
    ['DELETE', 'tickets/000000000000000000000001'], ['PATCH', 'registration-settings'], ['GET', 'publishing'], ['PATCH', 'publishing']]) {
    assert.equal((await request(app, `${phaseThree}/${route}`, { method, headers: protectedHeaders })).status, 401);
    if (method !== 'GET') assert.equal((await request(app, `${phaseThree}/${route}`, { method })).status, 403);
  }
  assert.equal((await request(app, '/public/events/invalid_slug')).status, 404);
  const registration = '/public/events/example-workshop/registrations';
  assert.equal((await request(app, registration, { method: 'POST' })).status, 403);
  assert.equal((await request(app, registration, { method: 'POST', headers: protectedHeaders, body: '{}' })).status, 400);
  assert.equal((await request(app, '/auth/signup', { method: 'POST' })).status, 403);

  const invalid = await request(app, '/auth/signup', { method: 'POST', headers: protectedHeaders, body: '{}' });
  assert.equal(invalid.status, 400);
  assert.equal(invalid.headers['access-control-allow-origin'], origin);
  assert.ok(invalid.data.fields.email);
  assert.equal((await request(app, '/auth/login', { method: 'POST', headers: protectedHeaders, body: '{' })).status, 400);
  const logout = await request(app, '/auth/logout', { method: 'POST', headers: protectedHeaders });
  assert.equal(logout.status, 200);
  assert.match(String(logout.headers['set-cookie']), /HttpOnly; SameSite=Lax/);
  assert.equal((await request(app, '/does-not-exist')).status, 404);

  await assert.rejects(services.media.uploadLogo({
    mimetype: 'image/png', buffer: Buffer.from('89504e470d0a1a0a', 'hex'),
  }), { status: 503 });
  await assert.rejects(services.media.uploadLogo({
    mimetype: 'image/png', buffer: Buffer.from('invalid image'),
  }), { status: 400 });
  await assert.rejects(services.email.sendConfirmation({}), { status: 503 });
});
