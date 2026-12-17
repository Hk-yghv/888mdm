import test from 'node:test';
import assert from 'node:assert/strict';
import { getCustomerPortalToken } from './qrToken.js';

const token = 'abcdefghijklmnopqrstuvwxyz0123456789ABCDEFG';
const encryptedPayload = 'abcdefghijklmnop.ABCDEFGHIJKLMNOPQRST.abcdefghijklmnopqrstuvwxyz0123456789ABCDEFGHIJKLMNOPQRSTUVWX';

test('extracts the token from the Customer Portal QR URL', () => {
  assert.equal(
    getCustomerPortalToken(`https://portal.example/customer_log/?token=${token}`),
    token,
  );
});

test('accepts a raw QR token', () => {
  assert.equal(getCustomerPortalToken(token), token);
});

test('extracts the encrypted QR payload without exposing the raw credential', () => {
  assert.equal(
    getCustomerPortalToken(`https://portal.example/customer_log/?qr=${encodeURIComponent(encryptedPayload)}`),
    encryptedPayload,
  );
});

test('rejects QR content that is not a Customer Portal token or URL', () => {
  assert.throws(() => getCustomerPortalToken('https://example.com/'), /QR Code/);
});
