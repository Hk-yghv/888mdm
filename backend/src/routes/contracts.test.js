import test from 'node:test';
import assert from 'node:assert/strict';
import {
  addSystemFeeToPayoffAllocations,
  getUnenroleRequestDate,
  supportsAllSubBrandListing,
} from './contracts.js';

test('allows all-subbrand contract listing for all and comments stages', () => {
  assert.equal(supportsAllSubBrandListing('all'), true);
  assert.equal(supportsAllSubBrandListing('comments'), true);
  assert.equal(supportsAllSubBrandListing('activated'), false);
});

test('adds a manually entered system fee to the first payoff allocation', () => {
  assert.deepEqual(addSystemFeeToPayoffAllocations([
    { month: 1, amount: 100, otherAmount: 5 },
    { month: 2, amount: 50, otherAmount: 0 },
  ], 12.5), [
    { month: 1, amount: 112.5, otherAmount: 17.5 },
    { month: 2, amount: 50, otherAmount: 0 },
  ]);
});

test('leaves payoff allocations unchanged when no manual system fee is entered', () => {
  const allocations = [{ month: 1, amount: 100, otherAmount: 5 }];
  assert.equal(addSystemFeeToPayoffAllocations(allocations, 0), allocations);
});

test('parses the selected Unenrole date as Phnom Penh midnight', () => {
  assert.equal(
    getUnenroleRequestDate('2027-01-01').toISOString(),
    '2026-12-31T17:00:00.000Z',
  );
  assert.equal(getUnenroleRequestDate('2027-02-30'), null);
});
