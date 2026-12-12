function normalizeOrigin(value, variableName) {
  if (!value) return '';

  let url;
  try {
    url = new URL(value);
  } catch {
    throw new Error(`${variableName} must be a valid HTTP(S) origin`);
  }

  if (!['http:', 'https:'].includes(url.protocol) || url.pathname !== '/' || url.search || url.hash) {
    throw new Error(`${variableName} must contain only an HTTP(S) origin, without a path`);
  }
  return url.origin;
}

export function getAllowedFrontendOrigins(env = process.env) {
  const staffOrigins = env.STAFF_SYSTEM_ORIGIN
    ? [normalizeOrigin(env.STAFF_SYSTEM_ORIGIN, 'STAFF_SYSTEM_ORIGIN')]
    : env.NODE_ENV === 'production'
      ? []
      : [
          'http://localhost:5176',
          'http://127.0.0.1:5176',
          'http://localhost:4173',
          'http://127.0.0.1:4173',
        ];
  return new Set([
    normalizeOrigin(env.FRONTEND_ORIGIN || 'http://localhost:5173', 'FRONTEND_ORIGIN'),
    ...staffOrigins,
  ]);
}
