import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveSubBrandSelection } from './subBrandSelection.js';

test('restores a valid Subbrand or All selection and falls back when stale', () => {
  const subBrandIds = ['subbrand-1', 'subbrand-2'];

  assert.equal(resolveSubBrandSelection('subbrand-2', subBrandIds), 'subbrand-2');
  assert.equal(resolveSubBrandSelection('all', subBrandIds), 'all');
  assert.equal(resolveSubBrandSelection('removed-subbrand', subBrandIds), 'subbrand-1');
  assert.equal(resolveSubBrandSelection('all', []), '');
});
