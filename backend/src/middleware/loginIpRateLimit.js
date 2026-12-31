import {
  getProgressiveLoginLockDurationMs,
  getRetryAfterSeconds,
  LOGIN_FAILURES_BEFORE_LOCK,
} from '../utils/progressiveLoginLockout.js';

const WINDOW_MS = 60 * 1000;
const MAX_ATTEMPTS = 50;
const BLOCK_DURATION_MS = 15 * 60 * 1000;
const FAILURE_STATE_TTL_MS = 24 * 60 * 60 * 1000;

export function createLoginIpRateLimiter({
  windowMs = WINDOW_MS,
  maxAttempts = MAX_ATTEMPTS,
  blockDurationMs = BLOCK_DURATION_MS,
  failureStateTtlMs = FAILURE_STATE_TTL_MS,
  now = Date.now,
} = {}) {
  const attemptsByIp = new Map();
  const failedLoginsByIp = new Map();
  let lastCleanupAt = Number.NEGATIVE_INFINITY;

  function recordFailure(ip, failureThreshold = LOGIN_FAILURES_BEFORE_LOCK) {
    if (!ip) return { retryAfterSeconds: 0 };
    const requestTime = now();
    const threshold = Number.isSafeInteger(failureThreshold) && failureThreshold > 0
      ? failureThreshold
      : LOGIN_FAILURES_BEFORE_LOCK;
    let record = failedLoginsByIp.get(ip);
    if (record?.blockedUntil > requestTime) {
      return { retryAfterSeconds: getRetryAfterSeconds(record.blockedUntil, requestTime) };
    }
    if (!record || requestTime - record.lastFailureAt >= failureStateTtlMs) {
      record = { attempts: 0, lockoutLevel: 0, blockedUntil: 0 };
    }

    record.attempts += 1;
    record.lastFailureAt = requestTime;
    if (record.attempts >= threshold) {
      const lockDurationMs = getProgressiveLoginLockDurationMs(record.lockoutLevel);
      record.attempts = 0;
      record.lockoutLevel += 1;
      record.blockedUntil = requestTime + lockDurationMs;
    }
    failedLoginsByIp.set(ip, record);
    return {
      retryAfterSeconds: getRetryAfterSeconds(record.blockedUntil, requestTime),
    };
  }

  function recordSuccess(ip) {
    if (ip) failedLoginsByIp.delete(ip);
  }

  function getActiveLocks(requestTime = now()) {
    const activeLocks = [];
    for (const [ip, record] of failedLoginsByIp) {
      if (record.blockedUntil > requestTime) {
        activeLocks.push({
          ip,
          source: 'failed_login',
          blockedUntil: new Date(record.blockedUntil).toISOString(),
        });
      }
    }
    for (const [ip, record] of attemptsByIp) {
      if (record.blockedUntil > requestTime) {
        activeLocks.push({
          ip,
          source: 'request_limit',
          blockedUntil: new Date(record.blockedUntil).toISOString(),
        });
      }
    }
    return activeLocks;
  }

  function releaseIp(ip) {
    if (!ip) return;
    attemptsByIp.delete(ip);
    failedLoginsByIp.delete(ip);
  }

  function loginIpRateLimiter(req, res, next) {
    const requestTime = now();
    const ip = String(req.ip || req.socket?.remoteAddress || '').toLowerCase();
    if (!ip) return next(new Error('Unable to determine client IP for login rate limiting'));

    if (requestTime - lastCleanupAt >= windowMs) {
      for (const [trackedIp, record] of attemptsByIp) {
        const windowExpired = requestTime - record.windowStartedAt >= windowMs;
        if (windowExpired && record.blockedUntil <= requestTime) attemptsByIp.delete(trackedIp);
      }
      for (const [trackedIp, record] of failedLoginsByIp) {
        if (requestTime - record.lastFailureAt >= failureStateTtlMs
          && record.blockedUntil <= requestTime) {
          failedLoginsByIp.delete(trackedIp);
        }
      }
      lastCleanupAt = requestTime;
    }

    const failedLogin = failedLoginsByIp.get(ip);
    const failureRetryAfterSeconds = getRetryAfterSeconds(failedLogin?.blockedUntil, requestTime);
    if (failureRetryAfterSeconds) {
      return res
        .set('Retry-After', String(failureRetryAfterSeconds))
        .status(429)
        .json({ message: 'Too many login attempts. Try again later.' });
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
  }

  loginIpRateLimiter.recordFailure = recordFailure;
  loginIpRateLimiter.recordSuccess = recordSuccess;
  loginIpRateLimiter.getActiveLocks = getActiveLocks;
  loginIpRateLimiter.releaseIp = releaseIp;
  return loginIpRateLimiter;
}

export const loginIpRateLimiter = createLoginIpRateLimiter();
