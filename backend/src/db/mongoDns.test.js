import test from 'node:test';
import assert from 'node:assert/strict';
import { getMongoDnsServers } from './mongoDns.js';

test('parses configured DNS servers and ignores empty entries', () => {
  assert.deepEqual(getMongoDnsServers(' 8.8.8.8, ,1.1.1.1 '), ['8.8.8.8', '1.1.1.1']);
});

test('returns no override when DNS servers are not configured', () => {
  assert.deepEqual(getMongoDnsServers(''), []);
});
