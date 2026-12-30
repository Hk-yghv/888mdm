import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getProgressiveLoginLockDurationMs,
  getRetryAfterSeconds,
  recordAccountLoginFailure,
  MAX_LOGIN_LOCK_MS,
} from './progressiveLoginLockout.js';

test('increases login lock duration exponentially and caps it at 15 minutes', () => {
  assert.deepEqual(
    [0, 1, 2, 3, 4, 5].map(getProgressiveLoginLockDurationMs),
    [30_000, 60_000, 120_000, 240_000, 480_000, MAX_LOGIN_LOCK_MS],
  );
  assert.equal(getProgressiveLoginLockDurationMs(20), MAX_LOGIN_LOCK_MS);
});

test('calculates a positive Retry-After value only while a lock is active', () => {
  const now = Date.now();
  assert.equal(getRetryAfterSeconds(new Date(now + 1_100), now), 2);
  assert.equal(getRetryAfterSeconds(new Date(now), now), 0);
});

test('locks an Account after three failures and escalates the next lockout', () => {
  const now = new Date('2026-12-30T00:00:00.000Z');
  const account = { loginAttempts: 0, loginLockoutLevel: 0 };

  assert.equal(recordAccountLoginFailure(account, now), 0);
  assert.equal(recordAccountLoginFailure(account, now), 0);
  assert.equal(recordAccountLoginFailure(account, now), 30);
  assert.equal(account.loginAttempts, 0);
  assert.equal(account.loginLockoutLevel, 1);
  assert.equal(account.loginLockedUntil.toISOString(), '2026-12-30T00:00:30.000Z');

  assert.equal(recordAccountLoginFailure(account, now), 0);
  assert.equal(recordAccountLoginFailure(account, now), 0);
  assert.equal(recordAccountLoginFailure(account, now), 60);
  assert.equal(account.loginLockoutLevel, 2);
  assert.equal(account.loginLockedUntil.toISOString(), '2026-12-30T00:01:00.000Z');
});
