import test from 'node:test';
import assert from 'node:assert/strict';
import { includesAllBrands, requireSettingsRead } from './settingsReadAccess.js';

const route = '/settings/product_device/list';

test('allows all-brand Settings reads for unrestricted Accounts', () => {
  assert.equal(includesAllBrands({ query: { includeAllBrands: 'true' }, account: { permissions: {} } }, route, 'model'), true);
  assert.doesNotThrow(() => requireSettingsRead({ isSuperAdmin: true }, route, 'model'));
});

test('requires page Read before allowing all-brand Settings reads', () => {
  const req = {
    query: { includeAllBrands: 'true' },
    account: { permissions: { [route]: { read: false } } },
  };

  assert.throws(() => includesAllBrands(req, route, 'model'), { status: 403 });
});

test('requires Read on a tab when tab permissions are configured', () => {
  const req = {
    account: {
      permissions: {
        [route]: { read: true },
        [`${route}::tab:model`]: { read: true },
        [`${route}::tab:term`]: { read: false },
      },
    },
  };

  assert.doesNotThrow(() => requireSettingsRead(req, route, 'model'));
  assert.throws(() => requireSettingsRead(req, route, 'term'), { status: 403 });
});

test('requires Color tab Read when Color settings are requested', () => {
  const req = {
    account: {
      permissions: {
        [route]: { read: true },
        [`${route}::tab:model`]: { read: true },
        [`${route}::tab:color`]: { read: false },
      },
    },
  };

  assert.throws(() => requireSettingsRead(req, route, 'color'), { status: 403 });
});
