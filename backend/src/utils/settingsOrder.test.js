import assert from 'node:assert/strict';
import test from 'node:test';
import { getSettingsOrderSort, readSettingsOrderNumber } from './settingsOrder.js';

test('accepts only positive whole Order num values', () => {
  assert.equal(readSettingsOrderNumber(1), 1);
  assert.equal(readSettingsOrderNumber('12'), 12);
  for (const value of ['', '0', '-1', '1.5', 'invalid', Number.MAX_SAFE_INTEGER + 1]) {
    assert.throws(() => readSettingsOrderNumber(value), { status: 400 });
  }
});

test('uses opposite Order num sorting for admin tables and consumers', () => {
  assert.deepEqual(getSettingsOrderSort('desc'), {
    orderNum: -1,
    createdAt: -1,
    _id: -1,
  });
  assert.deepEqual(getSettingsOrderSort(), {
    orderNum: 1,
    createdAt: 1,
    _id: 1,
  });
});
