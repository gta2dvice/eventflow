import test from 'node:test';
import assert from 'node:assert/strict';
import { loadConfig } from '../src/config/env.js';

test('local demo mode requires a dedicated local database, development and loopback frontend', () => {
  const env = { NODE_ENV: 'development', ENABLE_DEMO_MODE: 'true', CLIENT_URL: 'http://localhost:5183',
    MONGODB_URI: 'mongodb://127.0.0.1:27017/eventflow_demo?replicaSet=rs0', JWT_SECRET: 'x'.repeat(32),
    SMTP_HOST: 'smtp.example.com', CLOUDINARY_CLOUD_NAME: 'example' };
  const config = loadConfig(env);
  assert.equal(config.demoMode, true);
  assert.equal(config.smtp.host, undefined);
  assert.equal(config.cloudinary.cloud_name, undefined);
  for (const override of [{ NODE_ENV:'production', CLIENT_URL:'https://localhost' }, { CLIENT_URL:'https://example.com' },
    { MONGODB_URI:'mongodb://localhost/production' }, { MONGODB_URI:'mongodb+srv://cluster.example/eventflow_demo' }]) {
    assert.throws(() => loadConfig({ ...env, ...override }), /Demo Mode requires/);
  }
  assert.equal(loadConfig({ ...env, ENABLE_DEMO_MODE:'' }).demoMode, false);
});
