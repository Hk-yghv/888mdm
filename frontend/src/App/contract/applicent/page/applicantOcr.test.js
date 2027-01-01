import test from 'node:test';
import assert from 'node:assert/strict';
import {
    getUnmatchedAddressPrefix,
    hasUnmatchedAddress,
    mapScannedAddress,
    prepareApplicantOcrFields,
} from './applicantOcr.js';

const locationIndex = {
    provinceLocations: [
        { id: '12', level: 'province', name: 'ភ្នំពេញ', nameKh: 'ភ្នំពេញ', nameEn: 'Phnom Penh' },
    ],
    locationsByParentId: new Map([
        ['12', [
            { id: '1201', level: 'district', name: 'ចំការមន', nameKh: 'ចំការមន', nameEn: 'Chamkar Mon' },
        ]],
        ['1201', [
            { id: '120101', level: 'commune', name: 'ទន្លេបាសាក់', nameKh: 'ទន្លេបាសាក់', nameEn: 'Tonle Bassac' },
        ]],
    ]),
};

test('maps OCR address names through the current parent-child location hierarchy', () => {
    assert.deepEqual(mapScannedAddress({
        permanentProvince: 'Phnom Penh',
        permanentDistrict: 'Chamkar Mon',
        permanentCommune: 'Tonle Bassac',
        permanentVillage: 'Village not in local data',
    }, 'permanent', locationIndex), {
        permanentProvince: 'ភ្នំពេញ',
        permanentDistrict: 'ចំការមន',
        permanentCommune: 'ទន្លេបាសាក់',
        permanentVillage: 'Village not in local data',
    });
});

test('omits blank OCR values and retains unmatched recognized values for manual review', () => {
    assert.deepEqual(prepareApplicantOcrFields({
        nameEn: ' HONG SODA ',
        idNumber: '',
        birthProvince: 'Unknown Province',
        birthDistrict: 'Unknown District',
    }, locationIndex), {
        nameEn: 'HONG SODA',
        birthProvince: 'Unknown Province',
        birthDistrict: 'Unknown District',
    });
});

test('identifies the first OCR address that needs the web-search fallback', () => {
    assert.equal(hasUnmatchedAddress({
        permanentProvince: 'Phnom Penh',
        permanentDistrict: 'Chamkar Mon',
        permanentCommune: 'Tonle Bassac',
    }, 'permanent', locationIndex), false);
    assert.equal(getUnmatchedAddressPrefix({
        permanentProvince: 'Unknown Province',
        permanentVillage: 'Old Village',
        birthProvince: 'Phnom Penh',
        birthDistrict: 'Chamkar Mon',
        birthCommune: 'Tonle Bassac',
    }, locationIndex), 'permanent');
});
