import test from 'node:test';
import assert from 'node:assert/strict';
import { getContractTenantFilter, runWithTenantContext } from './tenantContext.js';

test('contract filters include both the Account Brand and active Subbrand', () => {
  const filter = runWithTenantContext({
    brandId: '507f1f77bcf86cd799439011',
    subBrandId: '507f1f77bcf86cd799439012',
  }, getContractTenantFilter);

  assert.ok(filter['data.brandId'].$in.some((value) => String(value) === '507f1f77bcf86cd799439011'));
  assert.ok(filter['data.subBrandId'].$in.some((value) => String(value) === '507f1f77bcf86cd799439012'));
  assert.equal(Object.keys(getContractTenantFilter()).length, 0);
});

test('all-Subbrand filters remain scoped to the Account Brand and allowed Subbrands', () => {
  const filter = runWithTenantContext({
    brandId: '507f1f77bcf86cd799439011',
    subBrandId: '507f1f77bcf86cd799439012',
    availableSubBrandIds: [
      '507f1f77bcf86cd799439012',
      '507f1f77bcf86cd799439013',
    ],
    allSubBrands: true,
  }, getContractTenantFilter);

  assert.ok(filter['data.brandId'].$in.some((value) => String(value) === '507f1f77bcf86cd799439011'));
  assert.deepEqual(
    new Set(filter['data.subBrandId'].$in.map(String)),
    new Set(['507f1f77bcf86cd799439012', '507f1f77bcf86cd799439013']),
  );
});

test('all-Subbrand filters with no allowed Subbrands cannot return contracts', () => {
  const filter = runWithTenantContext({
    brandId: '507f1f77bcf86cd799439011',
    availableSubBrandIds: [],
    allSubBrands: true,
  }, getContractTenantFilter);

  assert.ok(filter['data.brandId'].$in.some((value) => String(value) === '507f1f77bcf86cd799439011'));
  assert.deepEqual(filter['data.subBrandId'].$in, []);
});
