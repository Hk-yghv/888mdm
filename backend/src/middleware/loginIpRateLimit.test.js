import test from 'node:test';
import assert from 'node:assert/strict';
import { createLoginIpRateLimiter } from './loginIpRateLimit.js';

function makeRequest(limiter, ip) {
  let nextCalled = false;
  const response = {
    headers: {},
    set(name, value) {
      this.headers[name] = value;
      return this;
    },
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(body) {
      this.body = body;
      return this;
    },
  };

  limiter({ ip }, response, () => {
    nextCalled = true;
  });

  return { nextCalled, ...response };
}

test('allows 50 login requests per IP, then blocks that IP for 15 minutes', () => {
  let currentTime = 1000;
  const limiter = createLoginIpRateLimiter({ now: () => currentTime });

  for (let attempt = 0; attempt < 50; attempt += 1) {
    assert.equal(makeRequest(limiter, '203.0.113.1').nextCalled, true);
  }

  const blocked = makeRequest(limiter, '203.0.113.1');
  assert.equal(blocked.nextCalled, false);
  assert.equal(blocked.statusCode, 429);
  assert.equal(blocked.headers['Retry-After'], '900');

  currentTime += 15 * 60 * 1000;
  assert.equal(makeRequest(limiter, '203.0.113.1').nextCalled, true);
});

test('tracks IPs separately and resets the count after one minute', () => {
  let currentTime = 1000;
  const limiter = createLoginIpRateLimiter({
    maxAttempts: 2,
    now: () => currentTime,
  });

  assert.equal(makeRequest(limiter, '203.0.113.1').nextCalled, true);
  assert.equal(makeRequest(limiter, '203.0.113.1').nextCalled, true);
  assert.equal(makeRequest(limiter, '203.0.113.2').nextCalled, true);

  currentTime += 60 * 1000;
  assert.equal(makeRequest(limiter, '203.0.113.1').nextCalled, true);
});

test('locks IPs after three failed logins, escalates each time, and resets after success', () => {
  let currentTime = 1000;
  const limiter = createLoginIpRateLimiter({ now: () => currentTime });
  const ip = '203.0.113.1';

  for (let attempt = 0; attempt < 3; attempt += 1) {
    assert.equal(makeRequest(limiter, ip).nextCalled, true);
    const result = limiter.recordFailure(ip);
    assert.equal(result.retryAfterSeconds, attempt === 2 ? 30 : 0);
  }
  assert.equal(makeRequest(limiter, ip).headers['Retry-After'], '30');

  currentTime += 30 * 1000;
  for (let attempt = 0; attempt < 3; attempt += 1) {
    assert.equal(makeRequest(limiter, ip).nextCalled, true);
    const result = limiter.recordFailure(ip);
    assert.equal(result.retryAfterSeconds, attempt === 2 ? 60 : 0);
  }
  assert.equal(makeRequest(limiter, ip).headers['Retry-After'], '60');

  currentTime += 60 * 1000;
  limiter.recordSuccess(ip);
  for (let attempt = 0; attempt < 3; attempt += 1) {
    assert.equal(makeRequest(limiter, ip).nextCalled, true);
    const result = limiter.recordFailure(ip);
    assert.equal(result.retryAfterSeconds, attempt === 2 ? 30 : 0);
  }
});

test('lists and releases active IP cooldowns', () => {
  let currentTime = 1000;
  const limiter = createLoginIpRateLimiter({ now: () => currentTime });
  const ip = '203.0.113.9';

  for (let attempt = 0; attempt < 3; attempt += 1) {
    makeRequest(limiter, ip);
    limiter.recordFailure(ip);
  }

  assert.deepEqual(limiter.getActiveLocks(), [{
    ip,
    source: 'failed_login',
    blockedUntil: new Date(currentTime + 30_000).toISOString(),
  }]);
  limiter.releaseIp(ip);
  assert.deepEqual(limiter.getActiveLocks(), []);
});

test('uses the configured Count threshold instead of the default IP failure threshold', () => {
  let currentTime = 1_000;
  const limiter = createLoginIpRateLimiter({ now: () => currentTime });

  for (let attempt = 1; attempt < 5; attempt += 1) {
    assert.deepEqual(limiter.recordFailure('203.0.113.15', 5), { retryAfterSeconds: 0 });
  }
  assert.equal(limiter.recordFailure('203.0.113.15', 5).retryAfterSeconds, 30);
  currentTime += 30_000;
  assert.deepEqual(limiter.recordFailure('203.0.113.15', 5), { retryAfterSeconds: 0 });
});
