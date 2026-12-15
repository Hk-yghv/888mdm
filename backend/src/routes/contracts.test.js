import test from 'node:test';
import assert from 'node:assert/strict';
import { supportsAllSubBrandListing } from './contracts.js';

test('allows all-subbrand contract listing for all and comments stages', () => {
  assert.equal(supportsAllSubBrandListing('all'), true);
  assert.equal(supportsAllSubBrandListing('comments'), true);
  assert.equal(supportsAllSubBrandListing('activated'), false);
});
