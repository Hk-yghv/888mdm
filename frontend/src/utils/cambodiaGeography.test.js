import test from 'node:test';
import assert from 'node:assert/strict';
import {
    buildCambodiaGeographyIndex,
    filterCambodiaLocationTree,
    filterCambodiaVillages,
    summarizeCambodiaProvinces,
} from './cambodiaGeography.js';

const sampleGeography = {
    provinces: [{
        province_code: '01',
        province_kh: 'ខេត្តមួយ',
        province_en: 'Province One',
        districts: [{
            district_code: '0101',
            district_kh: 'ស្រុកមួយ',
            district_en: 'District One',
            communes: [{
                commune_code: '010101',
                commune_kh: 'ឃុំមួយ',
                commune_en: 'Commune One',
                villages: [
                    { village_code: '01010101', village_kh: 'ភូមិមួយ', village_en: 'Village One' },
                    { village_code: '01010102', village_kh: 'ភូមិពីរ', village_en: 'Village Two' },
                ],
            }],
        }],
    }],
};

test('indexes every village with its province, district, and commune', () => {
    const index = buildCambodiaGeographyIndex(sampleGeography);

    assert.equal(index.provinceLocations.length, 1);
    assert.equal(index.villageRows.length, 2);
    assert.deepEqual(
        [
            index.villageRows[0].province.nameKh,
            index.villageRows[0].district.nameKh,
            index.villageRows[0].commune.nameKh,
            index.villageRows[0].village.nameKh,
        ],
        ['ខេត្តមួយ', 'ស្រុកមួយ', 'ឃុំមួយ', 'ភូមិមួយ'],
    );
    assert.equal(index.locationsByParentId.get('01')[0].id, '0101');
});

test('filters by selected ancestors and searches Khmer names, English names, and codes', () => {
    const { villageRows, locationTree } = buildCambodiaGeographyIndex(sampleGeography);

    assert.deepEqual(filterCambodiaVillages(villageRows, { districtCode: '0101' }).map(({ village }) => village.code), [
        '01010101',
        '01010102',
    ]);
    assert.deepEqual(filterCambodiaVillages(villageRows, { provinceCode: '01' }).map(({ village }) => village.code), [
        '01010101',
        '01010102',
    ]);
    assert.deepEqual(filterCambodiaVillages(villageRows, { communeCode: '010101', villageCode: '01010102' }).map(({ village }) => village.code), [
        '01010102',
    ]);
    assert.deepEqual(filterCambodiaVillages(villageRows, { query: 'Village Two' }).map(({ village }) => village.code), [
        '01010102',
    ]);
    assert.deepEqual(filterCambodiaVillages(villageRows, { query: '01010101' }).map(({ village }) => village.code), [
        '01010101',
    ]);
    assert.deepEqual(
        filterCambodiaLocationTree(locationTree, { query: 'Village Two' }).map((province) => province.children[0].children[0].children[0].code),
        ['01010102'],
    );
    assert.deepEqual(
        filterCambodiaLocationTree(locationTree, { villageCode: '01010102' }).map((province) => province.children[0].children[0].children[0].code),
        ['01010102'],
    );
    assert.equal(filterCambodiaLocationTree(locationTree, { query: 'Province One' })[0].children[0].children[0].children.length, 2);
    assert.deepEqual(summarizeCambodiaProvinces(villageRows).map((summary) => ({
        districts: summary.districtCount,
        communes: summary.communeCount,
        villages: summary.villageCount,
    })), [{ districts: 1, communes: 1, villages: 2 }]);
});
