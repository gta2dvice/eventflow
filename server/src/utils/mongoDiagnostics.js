const errorNames = new Set([
  'Error', 'TypeError', 'MongoAPIError', 'MongoAuthenticationError', 'MongoCompatibilityError',
  'MongoInvalidArgumentError', 'MongoMissingCredentialsError', 'MongoNetworkError', 'MongoNetworkTimeoutError',
  'MongoOperationTimeoutError', 'MongoParseError', 'MongoServerError', 'MongoServerSelectionError',
  'MongoTimeoutError', 'MongoUnexpectedServerResponseError', 'MongoWriteConcernError',
  'MongooseError', 'MongooseServerSelectionError',
]);

const errorCodes = new Set([
  'EACCES', 'EAI_AGAIN', 'ECONNREFUSED', 'ECONNRESET', 'EHOSTUNREACH', 'ENETUNREACH',
  'ENODATA', 'ENOTFOUND', 'EPERM', 'ETIMEOUT', 'ETIMEDOUT', 'ESERVFAIL', 'EREFUSED',
  'ERR_TLS_CERT_ALTNAME_INVALID', 'CERT_HAS_EXPIRED', 'DEPTH_ZERO_SELF_SIGNED_CERT',
  'SELF_SIGNED_CERT_IN_CHAIN', 'UNABLE_TO_VERIFY_LEAF_SIGNATURE', 'UNABLE_TO_GET_ISSUER_CERT_LOCALLY',
  'ERR_SSL_TLSV1_ALERT_INTERNAL_ERROR', 'ERR_SSL_WRONG_VERSION_NUMBER',
]);

function safeMessage(error) {
  // Free-form driver messages can echo hosts, usernames, commands and documents.
  // Match known error phrases and emit only controlled text.
  const { code, name, syscall } = error;
  const message = typeof error.message === 'string' ? error.message : '';
  if (message === 'MongoDB collection and index initialization failed.') return message;
  if (message === 'Set MONGODB_URI to a MongoDB connection string in server/.env.') return message;
  if (syscall === 'querySrv' || syscall === 'queryTxt') {
    const record = syscall === 'querySrv' ? 'SRV' : 'TXT';
    if (['ETIMEOUT', 'ETIMEDOUT'].includes(code)) return `DNS ${record} lookup timed out.`;
    if (['ENOTFOUND', 'ENODATA'].includes(code)) return `DNS ${record} record was not found.`;
    return `DNS ${record} lookup failed.`;
  }
  if (code === 18 || /authentication failed|bad auth|auth failed/i.test(message)) {
    return 'MongoDB authentication failed. Check the Atlas database user, password encoding, and authentication database.';
  }
  if (code === 13 || /not authorized|unauthorized/i.test(message)) {
    if (/createIndexes|createCollection/i.test(message)) return 'MongoDB denied a collection or index creation command.';
    return 'MongoDB denied an operation on the configured database.';
  }
  if (code === 11000 || /duplicate key/i.test(message)) {
    return 'MongoDB reported a duplicate key. Existing data may prevent a unique index from being created.';
  }
  if ([85, 86].includes(code)) return 'MongoDB reported an index definition conflict.';
  if (name === 'MongoParseError' || name === 'MongoInvalidArgumentError' || name === 'MongoMissingCredentialsError') {
    if (/unescaped|percent.encod/i.test(message)) return 'MongoDB rejected unescaped characters in the connection string.';
    return 'MongoDB rejected the connection string or one of its options.';
  }
  if (/CERT|^ERR_(TLS|SSL)|ISSUER/.test(String(code)) || /certificate|TLS alert|SSL alert/i.test(message)) {
    return 'MongoDB TLS handshake or certificate verification failed.';
  }
  if (syscall === 'getaddrinfo' || ['ENOTFOUND', 'EAI_AGAIN', 'ENODATA', 'ESERVFAIL'].includes(code)) {
    return 'A MongoDB hostname could not be resolved.';
  }
  if (code === 'ECONNREFUSED') return 'A MongoDB network connection was refused.';
  if (code === 'ECONNRESET') return 'A MongoDB network connection was reset.';
  if (['EACCES', 'EPERM', 'EHOSTUNREACH', 'ENETUNREACH'].includes(code)) {
    return 'The MongoDB network connection was blocked or the host was unreachable.';
  }
  if (['ETIMEOUT', 'ETIMEDOUT'].includes(code) || /timed out|timeout/i.test(message)) {
    return 'The MongoDB connection or operation timed out.';
  }
  if (name === 'MongooseServerSelectionError' || name === 'MongoServerSelectionError') {
    return 'The driver could not select a MongoDB server.';
  }
  return 'No additional safe message is available.';
}

export function formatMongoError(error) {
  const visited = new Set();
  const details = new Set();

  function append(current) {
    if (!current || visited.has(current) || visited.size >= 12) return;
    visited.add(current);

    const name = errorNames.has(current.name) ? current.name : 'Error';
    const code = Number.isSafeInteger(current.code) || errorCodes.has(current.code)
      ? String(current.code) : 'unavailable';
    details.add(`${name} (code: ${code}): ${safeMessage(current)}`);

    append(current.cause);
    // Server selection errors can hold the useful network failure per replica-set member.
    const servers = current.reason?.servers;
    if (servers instanceof Map) {
      for (const server of servers.values()) append(server.error);
    }
  }

  append(error);
  return [...details];
}
