const WINDOW_MS = 60 * 1000;
const MAX_ATTEMPTS = 50;
const BLOCK_DURATION_MS = 15 * 60 * 1000;

export function createLoginIpRateLimiter({
  windowMs = WINDOW_MS,
  maxAttempts = MAX_ATTEMPTS,
  blockDurationMs = BLOCK_DURATION_MS,
  now = Date.now,
} = {}) {
  const attemptsByIp = new Map();
  let lastCleanupAt = Number.NEGATIVE_INFINITY;

  return function loginIpRateLimiter(req, res, next) {
    const requestTime = now();
    const ip = req.ip || req.socket?.remoteAddress;
    if (!ip) return next(new Error('Unable to determine client IP for login rate limiting'));

    if (requestTime - lastCleanupAt >= windowMs) {
      for (const [trackedIp, record] of attemptsByIp) {
        const windowExpired = requestTime - record.windowStartedAt >= windowMs;
        if (windowExpired && record.blockedUntil <= requestTime) attemptsByIp.delete(trackedIp);
      }
      lastCleanupAt = requestTime;
    }

    let record = attemptsByIp.get(ip);
    if (record?.blockedUntil > requestTime) {
      const retryAfterSeconds = Math.ceil((record.blockedUntil - requestTime) / 1000);
      return res
        .set('Retry-After', String(retryAfterSeconds))
        .status(429)
        .json({ message: 'Too many login attempts. Try again later.' });
    }

    if (!record || requestTime - record.windowStartedAt >= windowMs) {
      record = { windowStartedAt: requestTime, attempts: 0, blockedUntil: 0 };
    }

    if (record.attempts >= maxAttempts) {
      record.blockedUntil = requestTime + blockDurationMs;
      attemptsByIp.set(ip, record);
      return res
        .set('Retry-After', String(Math.ceil(blockDurationMs / 1000)))
        .status(429)
        .json({ message: 'Too many login attempts. Try again later.' });
    }

    record.attempts += 1;
    attemptsByIp.set(ip, record);
    return next();
  };
}

export const loginIpRateLimiter = createLoginIpRateLimiter();
