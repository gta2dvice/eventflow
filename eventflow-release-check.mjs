import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { spawn, spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const root = process.cwd();
const windows = process.platform === 'win32';
const mime = 'image/png';
const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGNQd28GAAGKAPL56qEIAAAAAElFTkSuQmCC', 'base64');

function npm(args) {
  return new Promise((resolveRun, rejectRun) => {
    const child = spawn(windows ? 'cmd.exe' : 'npm', windows ? ['/d', '/c', 'npm', ...args] : args,
      { cwd: root, stdio: 'inherit' });
    child.once('error', rejectRun);
    child.once('exit', (code) => code === 0 ? resolveRun() : rejectRun(new Error(`npm ${args.join(' ')} exited with status ${code}.`)));
  });
}

function git(args, options = {}) {
  const result = spawnSync('git', args, { cwd: root, encoding: 'utf8', maxBuffer: 16 * 1024 * 1024, ...options });
  if (result.error) throw result.error;
  return result;
}

function decoded(value) {
  try { return decodeURIComponent(value); } catch { return value; }
}

function auditGit(config) {
  const index = git(['ls-files', '-z']);
  assert.equal(index.status, 0, 'Unable to read the Git index.');
  const isPrivateEnv = (path) => /(?:^|\/)\.env(?:\.[^/]+)?$/i.test(path) && !/\.example$/i.test(path);
  const tracked = index.stdout.split('\0').filter(isPrivateEnv);
  const history = git(['log', '--all', '--format=', '--name-only']);
  assert.equal(history.status, 0, 'Unable to inspect Git history for environment files.');
  const historical = [...new Set(history.stdout.split(/\r?\n/).filter(isPrivateEnv))];
  assert.equal(tracked.length + historical.length, 0, 'Private .env filenames appear in the index or available Git history. Review and rotate affected credentials before publishing.');
  const mongo = new URL(config.mongoUri);
  const secrets = [config.jwtSecret, config.cloudinary.api_secret, config.smtp.password, config.mongoUri, mongo.password, decoded(mongo.password)];
  const values = [...new Set(secrets)].filter((value) => typeof value === 'string' && value.length >= 6 && !/[\r\n]/.test(value));
  if (values.length) {
    const scan = git(['grep', '--cached', '-I', '-l', '-F', '-f', '-', '--'], { input: `${values.join('\n')}\n` });
    assert.equal(scan.status, 1, scan.status === 0 ? 'A configured secret appears in a tracked file. Review the index and rotate it before publishing.' : 'Git secret scan could not complete.');
  }
}

function safeFailure(error) {
  if (error.code === 'ERR_ASSERTION' || /^npm .* exited with status/.test(error.message)) return error.message.split('\n')[0];
  const details = [error.code, error.cause?.code, error.name].filter((value) => typeof value === 'string' && /^[a-z0-9_]+$/i.test(value));
  const httpCode = Number.isInteger(error.http_code) ? `HTTP ${error.http_code}` : '';
  return [...new Set([...details, httpCode].filter(Boolean))].join(', ') || 'Service request failed.';
}

async function check(name, action) {
  try {
    await action();
    console.log(`PASS  ${name}`);
    return true;
  } catch (error) {
    console.error(`FAIL  ${name} (${safeFailure(error)})`);
    process.exitCode = 1;
    return false;
  }
}

async function smokeMedia(config) {
  const { createMediaService } = await import(pathToFileURL(resolve(root, 'server/src/services/media.js')));
  const media = createMediaService(config.cloudinary);
  assert.ok(media.enabled, 'Cloudinary variables are incomplete.');
  const requireFromServer = createRequire(resolve(root, 'server/package.json'));
  const { v2: cloudinary } = requireFromServer('cloudinary');
  cloudinary.config({ ...config.cloudinary, secure: true });
  const asset = await media.uploadLogo({ mimetype: mime, buffer: png, size: png.length, originalname: 'eventflow-release-check.png' });
  assert.ok(asset?.publicId, 'Upload did not return a public asset ID.');
  try {
    const url = new URL(asset.url);
    assert.equal(url.protocol, 'https:', 'The uploaded image URL must use HTTPS.');
    const response = await fetch(url, { signal: AbortSignal.timeout(10000) });
    assert.ok(response.ok && response.headers.get('content-type')?.startsWith('image/'), 'Cloudinary did not serve the uploaded image.');
    assert.ok((await response.arrayBuffer()).byteLength > 0, 'Cloudinary returned an empty image.');
  } finally {
    const result = await cloudinary.uploader.destroy(asset.publicId, { resource_type: 'image', timeout: 10000 });
    assert.ok(['ok', 'not found'].includes(result.result), 'The temporary Cloudinary image could not be removed.');
  }
}

async function smokeMail(config) {
  const { createEmailService } = await import(pathToFileURL(resolve(root, 'server/src/services/email.js')));
  const recipient = config.smtp.user?.trim();
  assert.ok(recipient && /^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/.test(recipient) && !/\.(example|test|invalid|localhost)$/i.test(recipient),
    'SMTP_USER must be the controlled sender mailbox for this self-addressed test.');
  const email = createEmailService(config.smtp);
  assert.ok(email.enabled, 'SMTP variables are incomplete.');
  const result = await email.sendConfirmation({ to: recipient, participantName: 'EventFlow Release QA', eventName: 'EventFlow release check',
    ticketName: 'Verification', registrationId: `QA-${randomUUID()}` });
  assert.ok(result.accepted?.some((address) => String(address).toLowerCase() === recipient.toLowerCase()), 'The SMTP provider did not accept the test message for the controlled mailbox.');
}

async function main() {
  assert.ok(existsSync(resolve(root, 'server/src/config/env.js')) && existsSync(resolve(root, 'playwright.config.mjs')),
    'Run this script from the EventFlow repository root.');
  const { loadConfig } = await import(pathToFileURL(resolve(root, 'server/src/config/env.js')));
  const config = loadConfig();
  assert.equal(config.production, false, 'Run the live release check against the development database.');
  const cleanIndex = await check('Git index, private environment paths and known configured secrets', () => auditGit(config));
  if (!cleanIndex) return;
  await check('Production configuration validation', () => {
    const live = loadConfig({ ...process.env, NODE_ENV: 'production', CLIENT_URL: process.env.EVENTFLOW_PRODUCTION_URL || 'https://eventflow.example',
      COOKIE_SAME_SITE: 'lax', TRUST_PROXY: '1' });
    assert.ok(live.production && live.sameSite === 'lax');
  });
  await check('Backend tests', () => npm(['test']));
  await check('Production client build', () => npm(['run', 'build']));
  const mongo = await check('MongoDB Atlas connectivity', () => npm(['run', 'db:diagnose']));
  await check('Cloudinary upload, retrieval and cleanup', () => smokeMedia(config));
  await check('SMTP provider acceptance for the configured sender mailbox', () => smokeMail(config));
  if (mongo) {
    await check('TechNova 2027 demo seed', () => npm(['run', 'seed:demo']));
    await check('Playwright end-to-end suite', () => npm(['run', 'test:e2e']));
  } else {
    console.log('BLOCKED  TechNova demo seed and Playwright need a working database.');
  }
}

await main().catch((error) => { console.error(`Release check could not start (${safeFailure(error)})`); process.exitCode = 1; });
