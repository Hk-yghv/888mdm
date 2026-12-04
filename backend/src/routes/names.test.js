import test from 'node:test';
import assert from 'node:assert/strict';
import {
  canAssignNameBrands,
  getAssignedBrandIds,
  getNameAccessFilter,
  getNameBrandFilter,
  normalizeNameBrandIds,
} from './names.js';

const brandA = '507f1f77bcf86cd799439011';
const brandB = '507f1f77bcf86cd799439012';

test('normalizes Name Brand assignments and keeps one-Brand request compatibility', () => {
  assert.deepEqual(normalizeNameBrandIds(brandA), [brandA]);
  assert.deepEqual(normalizeNameBrandIds([brandA, brandB, brandA.toUpperCase()]), [brandA, brandB]);
});

test('rejects empty or invalid Name Brand assignments', () => {
  assert.throws(() => normalizeNameBrandIds([]), /at least one valid Brand/);
  assert.throws(() => normalizeNameBrandIds(['invalid']), /at least one valid Brand/);
});

test('only SuperAdmin can assign a Name to multiple Brands', () => {
  assert.equal(canAssignNameBrands({ isSuperAdmin: true }, [brandA, brandB]), true);
  assert.equal(canAssignNameBrands({ isSuperAdmin: false, brandId: brandA }, [brandA]), true);
  assert.equal(canAssignNameBrands({ isSuperAdmin: false, brandId: brandA }, [brandA, brandB]), false);
  assert.equal(canAssignNameBrands({ isSuperAdmin: false, brandId: brandA }, [brandB]), false);
});

test('scopes Name list and access queries to assigned Brands', () => {
  assert.deepEqual(getNameBrandFilter(brandA), { $or: [{ brandId: brandA }, { brandIds: brandA }] });
  assert.deepEqual(getNameAccessFilter({ isSuperAdmin: false, brandId: brandA }, 'name-id'), {
    _id: 'name-id',
    $or: [{ brandId: brandA }, { brandIds: brandA }],
  });
  assert.deepEqual(getNameAccessFilter({ isSuperAdmin: true }, 'name-id'), { _id: 'name-id' });
});

test('preserves both primary and additional Brand assignments', () => {
  assert.deepEqual(
    getAssignedBrandIds({ brandId: brandA, brandIds: [brandB] }).sort(),
    [brandA, brandB].sort(),
  );
});
