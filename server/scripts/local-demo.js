import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import { Organization } from '../src/models/Organization.js';

const password = randomBytes(24).toString('base64url');
const env = { ...process.env, NODE_ENV: 'development', ENABLE_DEMO_MODE: 'true',
  VITE_ENABLE_DEMO_MODE: 'true', EVENTFLOW_LOCAL_PASSWORD: password, CLIENT_URL: 'http://localhost:5173',
  VITE_API_URL: '/api', DEV_API_TARGET: 'http://127.0.0.1:5000', PORT: '5000',
  MONGODB_URI: 'mongodb://127.0.0.1:27017/eventflow_demo?replicaSet=rs0', JWT_SECRET: randomBytes(48).toString('hex') };
try {
  await mongoose.connect(env.MONGODB_URI, { serverSelectionTimeoutMS: 4000 });
  const hello = await mongoose.connection.db.admin().command({ hello: 1 });
  if (hello.setName !== 'rs0' || !hello.isWritablePrimary) throw Error('Replica set is not ready');
  await Organization.init();
  await Organization.findOneAndUpdate({ email: 'recording@eventflow.example', demoGenerated: true }, {
    $set: { passwordHash: await bcrypt.hash(password, 12) },
    $setOnInsert: { demoGenerated: true, email: 'recording@eventflow.example', name: 'TechNova Studio', phone: '+12025550142' }
  }, { upsert: true, runValidators: true });
} catch (error) {
  console.error('Demo startup failed (' + (error.code || error.name) + '). Start a local writable MongoDB replica set named rs0 on 127.0.0.1:27017. The recording account email must be available.');
  process.exitCode = 1;
} finally { await mongoose.disconnect(); }
if (!process.exitCode) {
  const dev = spawn(process.execPath, [process.env.npm_execpath, 'run', 'dev'], { env, stdio: 'inherit' });
  dev.on('exit', code => { process.exitCode = code ?? 1; });
}
