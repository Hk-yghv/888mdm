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
