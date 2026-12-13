import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeCustomerContractDocument } from './customerContractDocument.js';

const validPurchase = {
  contractType: 'purchase',
  customerNameKh: 'សុខ ស្រីនាង',
  dateOfBirth: '2000-02-29',
  idNumber: '123456789',
  idIssueDate: '2021-01-15',
  signedDate: '2026-12-12',
  currentVillage: 'ភូមិ១',
  currentCommune: 'ឃុំ១',
  currentDistrict: 'ស្រុក១',
  currentProvince: 'ខេត្ត១',
  phoneBrand: 'Apple',
  deviceModel: 'iPhone',
  color: 'Black',
  imeiSerial: '123456789012345',
  amount: '299.999',
};

test('normalizes purchase agreements and rounds USD amounts to cents', () => {
  const result = normalizeCustomerContractDocument(validPurchase);

  assert.equal(result.contractType, 'purchase');
  assert.equal(result.customerNameKh, 'សុខ ស្រីនាង');
  assert.equal(result.amount, 300);
  assert.equal(result.rentalTerm, '');
});

test('normalizes four optional contact entries', () => {
  const result = normalizeCustomerContractDocument({
    ...validPurchase,
    contacts: [{
      name: 'សុខ ដារ៉ា',
      phoneNumber: '012345678',
      relationship: 'បងប្អូន',
    }],
  });

  assert.deepEqual(result.contacts, [
    { name: 'សុខ ដារ៉ា', phoneNumber: '012345678', relationship: 'បងប្អូន' },
    { name: '', phoneNumber: '', relationship: '' },
    { name: '', phoneNumber: '', relationship: '' },
    { name: '', phoneNumber: '', relationship: '' },
  ]);
  assert.throws(
    () => normalizeCustomerContractDocument({
      ...validPurchase,
      contacts: Array.from({ length: 5 }, () => ({})),
    }),
    /Contacts must contain no more than 4 entries/,
  );
});

test('requires rental term and daily late penalty for rental agreements', () => {
  assert.throws(
    () => normalizeCustomerContractDocument({ ...validPurchase, contractType: 'rental' }),
    /Rental term is required/,
  );
  assert.throws(
    () => normalizeCustomerContractDocument({
      ...validPurchase,
      contractType: 'rental',
      rentalTerm: '12 ខែ',
      dailyLatePenalty: 0,
    }),
    /Daily late penalty must be greater than zero/,
  );
  const result = normalizeCustomerContractDocument({
    ...validPurchase,
    contractType: 'rental',
    rentalTerm: '12 ខែ',
    dailyLatePenalty: '2',
  });
  assert.equal(result.dailyLatePenalty, 2);
});

test('defaults to dual contracts and requires rental terms when no contract type is provided', () => {
  const dualContract = { ...validPurchase };
  delete dualContract.contractType;
  assert.throws(
    () => normalizeCustomerContractDocument(dualContract),
    /Rental term is required/,
  );

  const result = normalizeCustomerContractDocument({
    ...dualContract,
    rentalTerm: '12 ខែ',
    dailyLatePenalty: '2',
  });
  assert.equal(result.contractType, 'dual');
  assert.equal(result.amount, 300);
  assert.equal(result.rentalTerm, '12 ខែ');
  assert.equal(result.dailyLatePenalty, 2);
});

test('rejects invalid calendar dates, missing address regions, and unreasonable amounts', () => {
  assert.throws(
    () => normalizeCustomerContractDocument({ ...validPurchase, dateOfBirth: '2026-02-30' }),
    /Date of birth must be a valid date/,
  );
  assert.throws(
    () => normalizeCustomerContractDocument({ ...validPurchase, currentProvince: '' }),
    /Village, commune, district, and province are required/,
  );
  assert.throws(
    () => normalizeCustomerContractDocument({ ...validPurchase, amount: 0 }),
    /Amount must be greater than zero/,
  );
});
