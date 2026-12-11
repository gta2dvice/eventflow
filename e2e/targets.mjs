export function localOrigin(value, fallback) {
  const url = new URL(value || fallback);
  if (!['localhost', '127.0.0.1', '[::1]'].includes(url.hostname) || !['http:', 'https:'].includes(url.protocol) || url.href !== `${url.origin}/`) {
    throw new Error('Playwright targets must be loopback HTTP(S) origins without credentials or a path.');
  }
  return url.origin;
}

export function browserTargets(env = process.env) {
  return {
    frontend: localOrigin(env.E2E_FRONTEND_URL, 'http://localhost:5173'),
    backend: localOrigin(env.E2E_BACKEND_URL, 'http://localhost:5000'),
  };
}
