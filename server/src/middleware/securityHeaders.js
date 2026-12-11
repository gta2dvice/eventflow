export function securityHeaders(production) {
  const policy = [
    "default-src 'self'",
    "img-src 'self' blob: data: https://res.cloudinary.com",
    // The bundled QR scanner creates a local decoding worker.
    "worker-src 'self' blob:",
    "object-src 'none'",
    "frame-ancestors 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    ...(production ? ['upgrade-insecure-requests'] : []),
  ].join('; ');

  return (_req, res, next) => {
    res.set({
      'Content-Security-Policy': policy,
      'Cross-Origin-Opener-Policy': 'same-origin',
      'Referrer-Policy': 'strict-origin-when-cross-origin',
      'X-Content-Type-Options': 'nosniff',
      'X-Frame-Options': 'DENY',
    });
    if (production) res.set('Strict-Transport-Security', 'max-age=31536000');
    next();
  };
}
