import test from 'node:test';
import assert from 'node:assert/strict';
import { canManageBrand } from './brandAccess.js';

test('allows SuperAdmin to manage Brands outside the selected Brand', () => {
  assert.equal(canManageBrand({ isSuperAdmin: true, brandId: 'brand-a' }, 'brand-b'), true);
});

test('keeps regular Accounts limited to their selected Brand', () => {
  assert.equal(canManageBrand({ isSuperAdmin: false, brandId: 'brand-a' }, 'brand-a'), true);
  assert.equal(canManageBrand({ isSuperAdmin: false, brandId: 'brand-a' }, 'brand-b'), false);
});
