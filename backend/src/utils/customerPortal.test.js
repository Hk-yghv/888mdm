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
  assert.equal(encrypted.includes(token), false);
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
    status: 'redeemed',
    contractNumber: 'C-001',
    redemption: { status: 'Renew', type: 'Renew', redeemedAt: '2026-03-01' },
    registrationDate: { date: '2026-01-15', time: '10:30' },
    data: {
      customerId: 'ID-123',
      nameKh: 'អតិថិជន',
      gender: 'Female',
      dob: '01-01-1990',
      phones: ['012345678'],
      idType: 'National ID',
      phone: 'private-phone',
      idNumber: 'ID-PRIVATE',
      currentHouse: '12',
      currentStreet: 'Street 1',
      relativePhones: [{ name: 'Relative', relationship: 'Sibling', phone: '098765432' }],
      brand: 'Brand A',
      subBrand: 'Sub-brand A',
      product: 'Smartphone',
      deviceModel: 'Phone X',
      modelNumber: 'X-100',
      version: '128 GB',
      color: 'Black',
      capacity: '128 GB',
      imei: '123456789012345',
      serialNumber: 'SN-123',
      principal: 10,
      pawnPrice: 150,
    },
    disbursement: {
      date: '2026-01-01',
      amount: 150,
      dvReceipt: 'DV-001',
      paymentMethod2: 'Cash',
      fromAccount: 'internal-account',
    },
    paymentSchedule: {
      amount: 150,
      principalInstallmentRate: 10,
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
          paymentMethod: 'Cash',
          kind: 'installment',
          penaltyDays: 3,
          penaltyAmount: 3,
          comment: 'ERASE PHONE',
          checkedDate: '2026-02-02',
          submittedBy: 'internal-user',
        }],
      }],
    },
  }], { dailyPenaltyAmount: 1 });

  assert.equal(contract.data.nameKh, 'អតិថិជន');
  assert.equal(contract.data.principal, 150);
  assert.equal(contract.data.serviceRate, 10);
  assert.equal(contract.data.gender, 'Female');
  assert.equal(contract.data.phones[0], '012345678');
  assert.equal(contract.data.idNumber, 'ID-PRIVATE');
  assert.equal(contract.data.currentHouse, '12');
  assert.equal(contract.data.relativePhones[0].name, 'Relative');
  assert.equal(contract.redemption.status, 'Renew');
  assert.equal(contract.redemption.type, 'Renew');
  assert.equal(contract.redemption.redeemedAt, '2026-03-01');
  assert.equal(contract.data.brand, 'Brand A');
  assert.equal(contract.data.subBrand, 'Sub-brand A');
  assert.equal(contract.data.product, 'Smartphone');
  assert.equal(contract.data.version, '128 GB');
  assert.equal(contract.data.imei, '123456789012345');
  assert.equal(contract.data.serialNumber, 'SN-123');
  assert.equal(contract.registrationDate, '2026-01-15');
  assert.equal(contract.paymentSchedule.rows[0].total, 50);
  assert.equal(contract.paymentSchedule.rows[0].payments[0].receipt, 'OR-001');
  assert.equal(contract.paymentSchedule.rows[0].payments[0].paymentMethod, 'Cash');
  assert.equal(contract.paymentSchedule.rows[0].payments[0].kind, 'installment');
  assert.equal(contract.paymentSchedule.rows[0].payments[0].isErasedPhone, true);
  assert.equal('comment' in contract.paymentSchedule.rows[0].payments[0], false);
  assert.equal(contract.disbursement.receipt, 'DV-001');
  assert.equal(contract.disbursement.paymentMethod, 'Cash');
  assert.equal(contract.dailyPenaltyAmount, 1);
  assert.equal(contract.paymentSchedule.interestRate, 2.5);
  assert.equal(contract.paymentSchedule.principalInstallmentRate, 10);
  assert.equal(contract.paymentSchedule.termMonths, 12);
  assert.equal(contract.paymentSchedule.rows[0].customerPaid, 25);
  assert.equal(contract.paymentSchedule.rows[0].penaltyWaivedDays, 1);
  assert.equal(contract.paymentSchedule.rows[0].payments[0].penaltyAmount, 3);
  assert.equal('phone' in contract.data, false);
  assert.equal('fromAccount' in contract.disbursement, false);
  assert.equal('submittedBy' in contract.paymentSchedule.rows[0].payments[0], false);
});
