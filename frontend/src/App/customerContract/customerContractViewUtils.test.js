import test from 'node:test';
import assert from 'node:assert/strict';
import {
  englishColorName,
  mapContractToCustomerContractView,
  normalizeContractDateToIso,
} from './customerContractViewUtils.js';

test('englishColorName removes Khmer text while preserving English color names', () => {
  assert.equal(englishColorName('Natural Titanium (ធម្មជាតិ)'), 'Natural Titanium');
});

test('normalizeContractDateToIso handles DD-MM-YYYY, ISO, and invalid inputs', () => {
  assert.equal(normalizeContractDateToIso('05-09-2003'), '2003-09-05');
  assert.equal(normalizeContractDateToIso('27/4/2020'), '2020-04-27');
  assert.equal(normalizeContractDateToIso('2026-12-26T08:30:00.000Z'), '2026-12-26');
  assert.equal(normalizeContractDateToIso(''), '');
});

test('mapContractToCustomerContractView maps approved CEO Contract fields cleanly', () => {
  const mapped = mapContractToCustomerContractView({
    _id: 'contract-1',
    contractNumber: 'CT-0001',
    ceoStatus: 'Approved',
    registrationDate: '26-12-2026',
    dailyPenaltyAmount: 2,
    data: {
      nameKh: 'សុខ សាន្ត',
      nameEn: 'Sok San',
      dob: '15-03-1998',
      idNumber: '012345678',
      idCardValidFrom: '01-02-2021',
      permanentHouse: '20B',
      permanentStreet: '271',
      permanentVillage: 'ភូមិ២',
      permanentCommune: 'បឹងកេងកង១',
      permanentDistrict: 'បឹងកេងកង',
      permanentProvince: 'ភ្នំពេញ',
      currentHouse: '12A',
      currentStreet: '271',
      currentVillage: 'ភូមិ១',
      currentCommune: 'ទឹកថ្លា',
      currentDistrict: 'សែនសុខ',
      currentProvince: 'ភ្នំពេញ',
      brand: 'Apple',
      deviceModel: 'iPhone 15 Pro Max',
      color: 'Natural Titanium (ធម្មជាតិ)',
      imei: '356789012345678',
      serialNumber: 'SN-123456',
      pawnPrice: '850',
      term: '6 Months',
      termPeriods: '6',
      interestRate: '11.5',
      marketPrice: '1100',
      hotSale: '980',
    },
  });

  assert.deepEqual(mapped, {
    _id: 'contract-1',
    contractNumber: 'CT-0001',
    customerNameKh: 'សុខ សាន្ត',
    dateOfBirth: '1998-03-15',
    idNumber: '012345678',
    idIssueDate: '2021-02-01',
    signedDate: '2026-12-26',
    permanentHouse: '20B',
    permanentStreet: '271',
    permanentVillage: 'ភូមិ២',
    permanentCommune: 'បឹងកេងកង១',
    permanentDistrict: 'បឹងកេងកង',
    permanentProvince: 'ភ្នំពេញ',
    currentHouse: '12A',
    currentStreet: '271',
    currentVillage: 'ភូមិ១',
    currentCommune: 'ទឹកថ្លា',
    currentDistrict: 'សែនសុខ',
    currentProvince: 'ភ្នំពេញ',
    phoneBrand: 'Apple',
    deviceModel: '15 Pro Max',
    color: 'Natural Titanium',
    serialNumber: 'SN-123456',
    amount: '850',
    rentalTerm: '6',
    interestRate: '11.5',
    dailyLatePenalty: 2,
    marketPrice: '1100',
    hotSale: '980',
    isMainContract: true,
  });
});

test('mapContractToCustomerContractView uses saved Customer Contract address when permanent address is absent', () => {
  const existingDoc = {
    _id: 'doc-1',
    customerNameKh: 'គង់ ដារ៉ា',
    deviceModel: 'iPhone 14 Pro',
    imeiSerial: '111222333',
    color: 'Black (ខ្មៅ)',
    currentHouse: '20B',
    currentStreet: '271',
    currentVillage: 'ភូមិ២',
    currentCommune: 'បឹងកេងកង១',
    currentDistrict: 'បឹងកេងកង',
    currentProvince: 'ភ្នំពេញ',
  };
  assert.deepEqual(mapContractToCustomerContractView(existingDoc), {
    ...existingDoc,
    deviceModel: '14 Pro',
    color: 'Black',
    serialNumber: '111222333',
    permanentHouse: '20B',
    permanentStreet: '271',
    permanentVillage: 'ភូមិ២',
    permanentCommune: 'បឹងកេងកង១',
    permanentDistrict: 'បឹងកេងកង',
    permanentProvince: 'ភ្នំពេញ',
  });
});
