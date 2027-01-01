import assert from 'node:assert/strict';
import test from 'node:test';
import { getMailConfigEditChanges } from './mailConfigEditHistory.js';

test('records changed Mail Config fields without including secret values', () => {
  const existing = {
    name: 'Primary',
    account: 'old@example.com',
    phoneNumberLimit: 1,
    phoneNumbers: ['111'],
    description: 'Old description',
    oldPasswordEncrypted: 'encrypted-old-secret',
    newPasswordEncrypted: '',
    twoFactorEncrypted: '',
    pinEncrypted: '',
  };
  const body = {
    oldPassword: 'new-secret',
    newPassword: '',
    twoFactor: '',
    pin: '',
    clearOldPassword: false,
    clearNewPassword: false,
    clearTwoFactor: false,
    clearPin: false,
  };
  const values = {
    name: 'Primary',
    account: 'new@example.com',
    phoneNumberLimit: 1,
    phoneNumbers: ['111'],
    description: 'Old description',
  };

  const changes = getMailConfigEditChanges(existing, body, values);

  assert.deepEqual(changes, [
    { field: 'Account', before: 'old@example.com', after: 'new@example.com' },
    { field: 'Old Password', before: 'Configured', after: 'Updated' },
  ]);
  assert.equal(JSON.stringify(changes).includes('new-secret'), false);
});

test('records secret clearing and phone slot changes', () => {
  const existing = {
    name: 'Primary',
    account: 'user@example.com',
    phoneNumberLimit: 2,
    phoneNumbers: ['111', '222'],
    description: '',
    pinEncrypted: 'encrypted-pin',
  };
  const body = {
    clearPin: true,
    oldPassword: '',
    newPassword: '',
    twoFactor: '',
    pin: '',
  };
  const values = {
    name: 'Primary',
    account: 'user@example.com',
    phoneNumberLimit: 1,
    phoneNumbers: ['111'],
    description: '',
  };

  assert.deepEqual(getMailConfigEditChanges(existing, body, values), [
    { field: 'Phone number slots', before: 2, after: 1 },
    { field: 'Phone numbers', before: ['111', '222'], after: ['111'] },
    { field: 'Pin', before: 'Configured', after: 'Cleared' },
  ]);
});

test('records Order num changes without affecting Mail Config secrets', () => {
  const changes = getMailConfigEditChanges(
    { orderNum: 1, phoneNumbers: [], oldPasswordEncrypted: 'encrypted-secret' },
    {},
    { orderNum: 4 },
  );

  assert.deepEqual(changes, [
    { field: 'Order num', before: 1, after: 4 },
  ]);
});
