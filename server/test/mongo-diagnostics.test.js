import assert from 'node:assert/strict';
import test from 'node:test';
import { formatMongoError } from '../src/utils/mongoDiagnostics.js';

test('MongoDB diagnostics retain the DNS failure, code and error name while hiding private hosts', () => {
  const error = Object.assign(new Error('querySrv ETIMEOUT _mongodb._tcp.private.example.test'), {
    code: 'ETIMEOUT', syscall: 'querySrv',
  });
  assert.deepEqual(formatMongoError(error), ['Error (code: ETIMEOUT): DNS SRV lookup timed out.']);
});

test('MongoDB diagnostics locate nested authentication and index permission errors without logging raw details', () => {
  const password = 'fake-db-password';
  const uri = 'mongodb+srv://fake-user:' + password + '@private.example.test/privateDb';
  const auth = { name: 'MongoServerError', code: 8000, message: 'bad auth: authentication failed for ' + uri };
  const selection = {
    name: 'MongooseServerSelectionError',
    message: 'Could not connect to any servers for ' + uri,
    reason: { servers: new Map([['private.example.test', { error: auth }]]) },
  };
  const permission = new Error('MongoDB collection and index initialization failed.', {
    cause: {
      name: 'MongoServerError', code: 13,
      message: 'not authorized on privateDb to execute createIndexes with other-secret',
    },
  });

  const details = [...formatMongoError(selection), ...formatMongoError(permission)].join('\n');
  assert.match(details, /MongooseServerSelectionError/);
  assert.match(details, /MongoServerError \(code: 8000\): MongoDB authentication failed/);
  assert.match(details, /MongoServerError \(code: 13\): MongoDB denied a collection or index creation command/);
  for (const value of [uri, password, 'fake-user', 'privateDb', 'private.example.test', 'other-secret']) {
    assert.equal(details.includes(value), false);
  }
});

test('MongoDB diagnostics discard unrecognized free-form fields', () => {
  assert.deepEqual(formatMongoError({
    name: 'arbitrary-secret', code: 'secret-code', message: 'arbitrary-secret-message',
  }), ['Error (code: unavailable): No additional safe message is available.']);
});
