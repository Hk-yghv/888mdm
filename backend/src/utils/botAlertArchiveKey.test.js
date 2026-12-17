import assert from 'node:assert/strict';
import test from 'node:test';
import { DAILY_BOT_ALERT_TYPES, hashAlertKey } from './botAlertArchiveKey.js';

test('daily archive markers expire while event-based markers remain', () => {
  assert.deepEqual(DAILY_BOT_ALERT_TYPES, ['INS', 'DFF']);
  assert.equal(DAILY_BOT_ALERT_TYPES.includes('LMS'), false);
  assert.equal(DAILY_BOT_ALERT_TYPES.includes('WF'), false);
});

test('hashes an alert idempotency key consistently without retaining its value', () => {
  const firstHash = hashAlertKey('INS:setting:contract-row:destination:2026-12-17');
  assert.equal(firstHash, hashAlertKey('INS:setting:contract-row:destination:2026-12-17'));
  assert.match(firstHash, /^[a-f0-9]{64}$/);
  assert.notEqual(firstHash, 'INS:setting:contract-row:destination:2026-12-17');
});

test('rejects empty alert idempotency keys', () => {
  assert.throws(() => hashAlertKey(''), /idempotency key is required/);
});
