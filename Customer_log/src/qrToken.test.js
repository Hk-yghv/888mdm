import test from 'node:test';
import assert from 'node:assert/strict';
import { getCustomerPortalToken } from './qrToken.js';

const token = 'abcdefghijklmnopqrstuvwxyz0123456789ABCDEFG';

test('extracts the token from the Customer Portal QR URL', () => {
  assert.equal(
    getCustomerPortalToken(`https://portal.example/customer_log/?token=${token}`),
    token,
  );
});

test('accepts a raw QR token', () => {
  assert.equal(getCustomerPortalToken(token), token);
});

test('rejects QR content that is not a Customer Portal token or URL', () => {
  assert.throws(() => getCustomerPortalToken('https://example.com/'), /QR Code/);
});
