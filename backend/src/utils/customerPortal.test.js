import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createCustomerPortalQrToken,
  createCustomerPortalSession,
  CUSTOMER_PORTAL_SESSION_TTL_SECONDS,
  decryptCustomerPortalToken,
  encryptCustomerPortalToken,
  hashCustomerPortalToken,
  serializeCustomerPortalContracts,
  verifyCustomerPortalSession,
} from './customerPortal.js';

const secret = 'customer-portal-test-secret-that-is-long-enough';

test('creates random QR tokens and deterministic hashes without storing the raw value', () => {
  const token = createCustomerPortalQrToken();
  assert.equal(token.length, 43);
  assert.notEqual(token, createCustomerPortalQrToken());
  assert.equal(hashCustomerPortalToken(token), hashCustomerPortalToken(token));
  assert.match(hashCustomerPortalToken(token), /^[a-f0-9]{64}$/);
});

test('encrypts reusable QR credentials at rest and rejects tampered ciphertext', () => {
  const token = createCustomerPortalQrToken();
  const encrypted = encryptCustomerPortalToken(token, { secret });
  assert.notEqual(encrypted, token);
  assert.equal(decryptCustomerPortalToken(encrypted, { secret }), token);
  assert.throws(() => decryptCustomerPortalToken(`${encrypted}x`, { secret }));
});

test('signs expiring customer portal sessions and rejects tampering or expired tokens', () => {
  const now = Date.UTC(2026, 11, 12);
  const sessionToken = createCustomerPortalSession(
    { _id: 'credential-123', sessionVersion: 4 },
    { now, secret },
  );
  assert.deepEqual(verifyCustomerPortalSession(sessionToken, { now, secret }), {
    sub: 'credential-123',
    version: 4,
    exp: Math.floor(now / 1000) + CUSTOMER_PORTAL_SESSION_TTL_SECONDS,
  });
  assert.equal(verifyCustomerPortalSession(`${sessionToken}x`, { now, secret }), null);
  assert.equal(verifyCustomerPortalSession(sessionToken, { now: now + 31 * 24 * 60 * 60 * 1000, secret }), null);
});

test('returns only customer-facing read-only contract, schedule, and payment fields', () => {
  const [contract] = serializeCustomerPortalContracts([{
    _id: 'contract-1',
    status: 'activated',
    contractNumber: 'C-001',
    registrationDate: { date: '2026-01-15', time: '10:30' },
    data: {
      customerId: 'ID-123',
      nameKh: 'អតិថិជន',
      phone: 'private-phone',
      idNumber: 'private-id',
      deviceModel: 'Phone X',
      principal: 500,
    },
    disbursement: { date: '2026-01-01', amount: 500, fromAccount: 'internal-account' },
    paymentSchedule: {
      interestRate: 2.5,
      termMonths: 12,
      rows: [{
        month: 1,
        dueDate: '2026-02-01',
        principal: 40,
        interest: 10,
        totalDueMonth: 50,
        customerPaid: 25,
        penaltyDays: 3,
        penaltyWaivedDays: 1,
        penalty: 2,
        status: 'paid',
        payments: [{
          date: '2026-02-01',
          paymentAmount: 50,
          orReceipt: 'OR-001',
          penaltyDays: 3,
          penaltyAmount: 3,
          checkedDate: '2026-02-02',
          submittedBy: 'internal-user',
        }],
      }],
    },
  }], { dailyPenaltyAmount: 1 });

  assert.equal(contract.data.nameKh, 'អតិថិជន');
  assert.equal(contract.registrationDate, '2026-01-15');
  assert.equal(contract.paymentSchedule.rows[0].total, 50);
  assert.equal(contract.paymentSchedule.rows[0].payments[0].receipt, 'OR-001');
  assert.equal(contract.dailyPenaltyAmount, 1);
  assert.equal(contract.paymentSchedule.interestRate, 2.5);
  assert.equal(contract.paymentSchedule.termMonths, 12);
  assert.equal(contract.paymentSchedule.rows[0].customerPaid, 25);
  assert.equal(contract.paymentSchedule.rows[0].penaltyWaivedDays, 1);
  assert.equal(contract.paymentSchedule.rows[0].payments[0].penaltyAmount, 3);
  assert.equal('phone' in contract.data, false);
  assert.equal('idNumber' in contract.data, false);
  assert.equal('fromAccount' in contract.disbursement, false);
  assert.equal('submittedBy' in contract.paymentSchedule.rows[0].payments[0], false);
});
