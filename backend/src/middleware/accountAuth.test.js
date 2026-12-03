import test from 'node:test';
import assert from 'node:assert/strict';
import { createSessionToken, publicAccountSession, verifySessionToken } from './accountAuth.js';

test('verifies signed Account sessions and rejects modified tokens', () => {
  const previousSecret = process.env.ACCOUNT_SESSION_SECRET;
  process.env.ACCOUNT_SESSION_SECRET = 'session-secret-for-tests-0123456789';
  try {
    const token = createSessionToken({ _id: '507f1f77bcf86cd799439011', authVersion: 3 });
    const payload = verifySessionToken(token);
    assert.equal(payload.sub, '507f1f77bcf86cd799439011');
    assert.equal(payload.version, 3);
    assert.equal(typeof payload.exp, 'number');
    const [encodedPayload, signature] = token.split('.');
    const changedSignature = `${signature[0] === 'a' ? 'b' : 'a'}${signature.slice(1)}`;
    assert.equal(verifySessionToken(`${encodedPayload}.${changedSignature}`), null);
  } finally {
    if (previousSecret === undefined) delete process.env.ACCOUNT_SESSION_SECRET;
    else process.env.ACCOUNT_SESSION_SECRET = previousSecret;
  }
});

test('requires a configured session signing secret', () => {
  const previousSecret = process.env.ACCOUNT_SESSION_SECRET;
  delete process.env.ACCOUNT_SESSION_SECRET;
  try {
    assert.throws(
      () => createSessionToken({ _id: '507f1f77bcf86cd799439011' }),
      /ACCOUNT_SESSION_SECRET must be configured/,
    );
  } finally {
    if (previousSecret !== undefined) process.env.ACCOUNT_SESSION_SECRET = previousSecret;
  }
});

test('exposes all Brands and Subbrands in a protected Administrator session', () => {
  const brands = [{ _id: 'brand-1', name: 'First Brand' }, { _id: 'brand-2', name: 'Second Brand' }];
  const subBrands = [{ _id: 'subbrand-1', brandId: brands[0] }, { _id: 'subbrand-2', brandId: brands[1] }];
  const session = publicAccountSession({
    _id: 'account-1',
    accountId: 'AC-1',
    name: 'Administrator',
    username: '@administrator',
    isSuperAdmin: true,
    brands,
    subBrands,
  });

  assert.equal(session.account.isSuperAdmin, true);
  assert.equal(session.brand, brands[0]);
  assert.deepEqual(session.brands, brands);
  assert.deepEqual(session.subBrands, subBrands);
});

test('includes the Account page permissions in its session shape', () => {
  const permissions = { '/dashboard': { read: true }, '/settings/account/list': { read: false } };
  const session = publicAccountSession({
    _id: 'account-2',
    accountId: 'AC-2',
    name: 'Restricted Account',
    username: '@restricted',
    permissions,
  });

  assert.deepEqual(session.account.permissions, permissions);
});
