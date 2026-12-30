export const LOGIN_FAILURES_BEFORE_LOCK = 3;
export const INITIAL_LOGIN_LOCK_MS = 30 * 1000;
export const MAX_LOGIN_LOCK_MS = 15 * 60 * 1000;

export function getProgressiveLoginLockDurationMs(lockoutLevel = 0) {
  const level = Math.max(0, Math.floor(Number(lockoutLevel) || 0));
  return Math.min(INITIAL_LOGIN_LOCK_MS * (2 ** Math.min(level, 10)), MAX_LOGIN_LOCK_MS);
}

export function getRetryAfterSeconds(lockedUntil, now = Date.now()) {
  const lockedUntilMs = new Date(lockedUntil).getTime();
  return Number.isFinite(lockedUntilMs) && lockedUntilMs > now
    ? Math.ceil((lockedUntilMs - now) / 1000)
    : 0;
}

export function recordAccountLoginFailure(account, now = new Date()) {
  account.loginAttempts = (Number(account.loginAttempts) || 0) + 1;
  if (account.loginAttempts < LOGIN_FAILURES_BEFORE_LOCK) return 0;

  const lockDurationMs = getProgressiveLoginLockDurationMs(account.loginLockoutLevel);
  account.loginAttempts = 0;
  account.loginLockoutLevel = (Number(account.loginLockoutLevel) || 0) + 1;
  account.loginLockedUntil = new Date(now.getTime() + lockDurationMs);
  return Math.ceil(lockDurationMs / 1000);
}
