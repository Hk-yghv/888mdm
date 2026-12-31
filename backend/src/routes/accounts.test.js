import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getAccountUpdateFilter,
  normalizeDefaultPage,
  normalizeAccountUsername,
  normalizeAccountUsernameDisplay,
  normalizeMaxDeviceSessions,
  normalizeSubBrandIds,
  validatePermissions,
} from './accounts.js';

test('allows SuperAdmin to target Accounts across Brands while scoping regular Accounts', () => {
  assert.deepEqual(
    getAccountUpdateFilter({ isSuperAdmin: true, brandId: 'brand-a' }, 'account-id'),
    { _id: 'account-id' },
  );
  assert.deepEqual(
    getAccountUpdateFilter({ isSuperAdmin: false, brandId: 'brand-a' }, 'account-id'),
    { _id: 'account-id', brandId: 'brand-a' },
  );
});

test('normalizes legacy and multi-select Subbrand values without a selection limit', () => {
  const firstId = '507f1f77bcf86cd799439011';
  const secondId = '507f1f77bcf86cd799439012';
  const thirdId = '507f1f77bcf86cd799439013';

  assert.deepEqual(normalizeSubBrandIds(firstId), [firstId]);
  assert.deepEqual(normalizeSubBrandIds([firstId, secondId]), [firstId, secondId]);
  assert.deepEqual(normalizeSubBrandIds([firstId, firstId, secondId, thirdId]), [firstId, secondId, thirdId]);
  assert.deepEqual(normalizeSubBrandIds([firstId, firstId.toUpperCase()]), [firstId]);
  assert.deepEqual(normalizeSubBrandIds([]), []);
});

test('rejects invalid Subbrands', () => {
  assert.throws(() => normalizeSubBrandIds(['invalid']), /valid Subbrands/);
});

test('validates the Account device-session limit', () => {
  assert.equal(normalizeMaxDeviceSessions('1'), 1);
  assert.equal(normalizeMaxDeviceSessions(20), 20);
  assert.throws(() => normalizeMaxDeviceSessions(0), /whole number from 1 to 20/);
  assert.throws(() => normalizeMaxDeviceSessions(1.5), /whole number from 1 to 20/);
  assert.throws(() => normalizeMaxDeviceSessions(21), /whole number from 1 to 20/);
});

test('normalizes Account usernames with a required @ prefix', () => {
  assert.equal(normalizeAccountUsername('@Sample_User'), '@sample_user');
  assert.equal(normalizeAccountUsernameDisplay('@Sample_User'), '@Sample_User');
});

test('rejects Account usernames that do not match the allowed username format', () => {
  assert.throws(() => normalizeAccountUsername('Sample_User'), /must start with @/);
  assert.throws(() => normalizeAccountUsername('a'), /must start with @/);
  assert.throws(() => normalizeAccountUsername('@a'), /must start with @/);
  assert.throws(() => normalizeAccountUsername('@bad name'), /must start with @/);
});

test('accepts route permissions with Read and supported actions', () => {
  assert.deepEqual(
    validatePermissions({
      '/contracts': { read: true, create: true, edit: false },
      '/settings': { read: false },
    }),
    {
      '/contracts': { read: true, create: true, edit: false },
      '/settings': { read: false },
    },
  );
});

test('accepts Customer Portal QR permission only with Customer Read enabled', () => {
  const permissions = {
    '/customer': { read: true, portal_qr: true },
  };

  assert.deepEqual(validatePermissions(permissions), permissions);
  assert.throws(
    () => validatePermissions({ '/customer': { read: false, portal_qr: true } }),
    /Route actions require Read permission/,
  );
});

test('accepts Activated customer-link and UDID Device permissions', () => {
  const permissions = {
    '/contract/activate/activate_list': {
      read: true,
      view_facebook_uid: true,
      view_telegram_uid: false,
      view_url_file: true,
      view_udid_device: true,
      edit_udid_device: false,
      view_mail_config: true,
      edit_mail_config: false,
    },
    '/settings/mail_config/list': {
      read: true,
      create: true,
      edit: true,
      delete: false,
      history: true,
      view_secrets: false,
    },
  };

  assert.deepEqual(validatePermissions(permissions), permissions);
});

test('validates Account default landing page route paths', () => {
  assert.equal(normalizeDefaultPage('/dashboard'), '/dashboard');
  assert.equal(normalizeDefaultPage(''), '');
  assert.throws(() => normalizeDefaultPage('https://example.com'), /valid route path/);
  assert.throws(() => normalizeDefaultPage('//example.com'), /valid route path/);
  assert.throws(() => normalizeDefaultPage('/dashboard?x=1'), /valid route path/);
});

test('accepts tab permissions using the parent route and a stable tab key', () => {
  const permissions = {
    '/installment/check/check_list': { read: true },
    '/installment/check/check_list::tab:checked': { read: true, create: true, edit: true },
  };

  assert.deepEqual(validatePermissions(permissions), permissions);
});

test('accepts permissions for dropdown actions on table rows', () => {
  const permissions = {
    '/contract/applicant/applicant_list': { read: true, submit: true, cancel: true, link: true },
    '/contract/approve/approval_list::tab:enrole': { read: true, enrole: true, failed: true },
    '/installment/installment/installment_list::tab:all': {
      read: true,
      repayment: true,
      penalty: true,
      payment_schedule: true,
    },
  };

  assert.deepEqual(validatePermissions(permissions), permissions);
});

test('rejects actions on a route when Read is disabled', () => {
  assert.throws(
    () => validatePermissions({ '/contracts': { read: false, create: true } }),
    /Route actions require Read permission/,
  );
});

test('rejects unknown actions, invalid paths, and non-boolean values', () => {
  assert.throws(() => validatePermissions({ contracts: { read: true } }), /route or tab path/);
  assert.throws(() => validatePermissions({ '/contracts': { execute: true } }), /Unsupported permission action/);
  assert.throws(() => validatePermissions({ '/contracts': { read: 'yes' } }), /must be true or false/);
});
