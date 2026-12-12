import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import { Organization } from '../src/models/Organization.js';

const viteEntry = fileURLToPath(new URL('../../node_modules/vite/bin/vite.js', import.meta.url));
if (!existsSync(viteEntry)) throw Error('Install EventFlow dependencies with npm ci before starting the demo.');
const port = Number(process.env.EVENTFLOW_DEMO_MONGO_PORT || 27017);
if (!Number.isInteger(port) || port < 1 || port > 65535) throw Error('Invalid local demo MongoDB port');
const password = randomBytes(24).toString('base64url');
const env = { ...process.env, NODE_ENV: 'development', ENABLE_DEMO_MODE: 'true',
  VITE_ENABLE_DEMO_MODE: 'true', EVENTFLOW_LOCAL_PASSWORD: password, CLIENT_URL: 'http://localhost:5183',
  TRUST_PROXY: '0', COOKIE_SAME_SITE: 'lax',
  VITE_API_URL: '/api', DEV_API_TARGET: 'http://127.0.0.1:5100', PORT: '5100',
  MONGODB_URI: `mongodb://127.0.0.1:${port}/eventflow_demo?replicaSet=rs0`, JWT_SECRET: randomBytes(48).toString('hex') };
try {
  await mongoose.connect(env.MONGODB_URI, { serverSelectionTimeoutMS: 4000, directConnection: true });
  const hello = await mongoose.connection.db.admin().command({ hello: 1 });
  if (hello.setName !== 'rs0' || !hello.isWritablePrimary) throw Error('Replica set is not ready');
  await Organization.init();
  await Organization.findOneAndUpdate({ email: 'recording@eventflow.example', demoGenerated: true }, {
    $set: { passwordHash: await bcrypt.hash(password, 12) },
    $setOnInsert: { demoGenerated: true, email: 'recording@eventflow.example', name: 'TechNova Studio', phone: '+12025550142' }
  }, { upsert: true, runValidators: true });
} catch (error) {
  console.error('Demo startup failed (' + (error.code || error.name) + '). Start a local writable MongoDB replica set named rs0 on the configured local port. The recording account email must be available.');
  process.exitCode = 1;
} finally { await mongoose.disconnect(); }
if (!process.exitCode) {
  const root = fileURLToPath(new URL('../../', import.meta.url));
  const api = spawn(process.execPath, ['server/src/index.js'], { cwd: root, env, stdio: 'inherit' });
  const vite = spawn(process.execPath, [viteEntry, '--strictPort', '--port', '5183', '--bypass-lock', '--host', 'localhost'],
    { cwd: fileURLToPath(new URL('../../client/', import.meta.url)), env, stdio: 'inherit' });
  let stopping = false;
  function stop(code) {
    if (stopping) return;
    stopping = true;
    process.exitCode = code;
    api.kill(); vite.kill();
  }
  for (const child of [api, vite]) child.on('exit', code => stop(code ?? 1));
  for (const signal of ['SIGTERM','SIGINT']) process.once(signal, () => stop(0));
}
