import test from 'node:test';
import assert from 'node:assert/strict';
import { getAllowedFrontendOrigins } from './frontendOrigins.js';

test('allows standard local staff origins only outside production', () => {
  const developmentOrigins = getAllowedFrontendOrigins({ NODE_ENV: 'development' });
  assert.equal(developmentOrigins.has('http://localhost:5176'), true);
  assert.equal(developmentOrigins.has('http://127.0.0.1:5176'), true);
  assert.equal(developmentOrigins.has('http://localhost:4173'), true);
  assert.equal(developmentOrigins.has('http://127.0.0.1:4173'), true);

  const productionOrigins = getAllowedFrontendOrigins({ NODE_ENV: 'production' });
  assert.equal(productionOrigins.has('http://localhost:5176'), false);
  assert.equal(productionOrigins.has('http://127.0.0.1:5176'), false);
});

test('uses the configured staff origin in production', () => {
  const origins = getAllowedFrontendOrigins({
    NODE_ENV: 'production',
    STAFF_SYSTEM_ORIGIN: 'https://staff.example.com',
  });
  assert.equal(origins.has('https://staff.example.com'), true);
  assert.equal(origins.has('http://localhost:5176'), false);
});

test('normalizes a trailing slash but rejects origin paths', () => {
  const origins = getAllowedFrontendOrigins({
    NODE_ENV: 'production',
    STAFF_SYSTEM_ORIGIN: 'http://localhost:5176/',
  });
  assert.equal(origins.has('http://localhost:5176'), true);

  assert.throws(
    () => getAllowedFrontendOrigins({
      NODE_ENV: 'production',
      STAFF_SYSTEM_ORIGIN: 'http://localhost:5176/staff',
    }),
    /without a path/,
  );
});
