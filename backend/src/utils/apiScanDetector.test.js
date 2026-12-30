import test from 'node:test';
import assert from 'node:assert/strict';
import { createApiScanDetector } from './apiScanDetector.js';

test('detects repeated missing API paths once per IP and time window', () => {
  const detect = createApiScanDetector({ threshold: 2, windowMs: 60_000, maxSamples: 2 });

  assert.equal(detect({ ip: '203.0.113.1', path: '/api/a', method: 'GET', now: 1000 }), null);
  assert.deepEqual(
    detect({ ip: '203.0.113.1', path: '/api/b', method: 'POST', now: 2000 }),
    {
      ip: '203.0.113.1',
      count: 2,
      method: 'POST',
      apiPaths: ['/api/a', '/api/b'],
      windowStartedAt: new Date(1000),
    },
  );
  assert.equal(detect({ ip: '203.0.113.1', path: '/api/c', method: 'GET', now: 3000 }), null);
  assert.equal(detect({ ip: '203.0.113.2', path: '/api/a', method: 'GET', now: 3000 }), null);
  assert.equal(detect({ ip: '203.0.113.1', path: '/api/c', method: 'GET', now: 61_000 }), null);
  assert.equal(
    detect({ ip: '203.0.113.1', path: '/api/d', method: 'GET', now: 61_001 }).count,
    2,
  );
});
