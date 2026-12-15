import assert from 'node:assert/strict';
import test from 'node:test';
import { wouldCreateHierarchyCycle } from './teamOrganizationHierarchy.js';

test('detects a parent cycle before updating an organization node', () => {
  const rows = [
    { _id: 'root', parentId: null },
    { _id: 'manager', parentId: 'root' },
    { _id: 'lead', parentId: 'manager' },
  ];

  assert.equal(wouldCreateHierarchyCycle(rows, 'root', 'lead'), true);
  assert.equal(wouldCreateHierarchyCycle(rows, 'lead', 'root'), false);
  assert.equal(wouldCreateHierarchyCycle(rows, 'lead', null), false);
});
