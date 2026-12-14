import assert from 'node:assert/strict';
import test from 'node:test';
import {
    filterCustomerGroups,
    filterCustomerGroupsBySubBrand,
    filterCustomerGroupsBySearch,
    getFirstCycleCustomerGroups,
    getCustomerAge,
    groupCustomerContracts,
    summarizeCustomerGroups,
    summarizeCustomerGroupsBySubBrand,
} from './customerReportUtils.js';

const contracts = [
    {
        _id: 'old-active',
        status: 'activated',
        createdAt: '2026-01-05T00:00:00.000Z',
        registrationDate: { date: '05-01-2026' },
        deviceStatus: 'Enroled',
        data: {
            customerId: 'ID-1',
            subBrandId: 'sub-1',
            subBrand: 'Sub One',
            lostMode: 'LostMode',
            deviceModel: 'Phone',
        },
    },
    {
        _id: 'old-redeem',
        status: 'pending_unenrole',
        createdAt: '2026-04-05T00:00:00.000Z',
        deviceStatus: 'Pending Unenrole',
        data: {
            customerId: 'ID-1',
            subBrandId: 'sub-1',
            subBrand: 'Sub One',
            deviceModel: 'Phone',
        },
    },
    {
        _id: 'new-customer',
        status: 'activated',
        createdAt: '2026-05-10T00:00:00.000Z',
        registrationDate: { date: '10-05-2026' },
        deviceStatus: 'Enroled',
        data: {
            customerId: 'ID-2',
            subBrandId: 'sub-2',
            subBrand: 'Sub Two',
            lostMode: 'LostPhone',
            deviceModel: 'Phone',
        },
    },
    {
        _id: 'unfinished',
        status: 'applicant',
        createdAt: '2026-05-11T00:00:00.000Z',
        data: { customerId: 'ID-3', subBrandId: 'sub-2', subBrand: 'Sub Two' },
    },
];

test('groups contracts by customer ID, calculates cycle and chooses the latest contracted status', () => {
    const groups = groupCustomerContracts(contracts);
    const oldCustomer = groups.find(({ key }) => key === 'id:id-1');

    assert.equal(groups.length, 3);
    assert.equal(oldCustomer.cycle, 2);
    assert.equal(oldCustomer.latestContract._id, 'old-redeem');
    assert.equal(oldCustomer.customerDate, '2026-01-05');
});

test('returns only customers whose contract cycle is one', () => {
    const groups = getFirstCycleCustomerGroups(contracts);

    assert.deepEqual(groups.map(({ key, cycle }) => [key, cycle]), [
        ['id:id-2|brand:unassigned', 1],
    ]);
});

test('counts Redeem customers separately by brand and excludes later cycles within each brand', () => {
    const groups = getFirstCycleCustomerGroups([
        {
            _id: 'redeemed-brand-a',
            status: 'redeemed',
            data: { customerId: 'ID-SAME', brandId: 'brand-a', brand: 'Brand A' },
        },
        {
            _id: 'activated-brand-b',
            status: 'activated',
            data: { customerId: 'ID-SAME', brandId: 'brand-b', brand: 'Brand B' },
        },
        {
            _id: 'activated-brand-c',
            status: 'activated',
            data: { customerId: 'ID-MULTI', brandId: 'brand-c', brand: 'Brand C' },
        },
        {
            _id: 'redeemed-brand-c',
            status: 'redeemed',
            data: { customerId: 'ID-MULTI', brandId: 'brand-c', brand: 'Brand C' },
        },
    ]);

    assert.deepEqual(groups.map(({ latestContract }) => latestContract._id), [
        'redeemed-brand-a',
        'activated-brand-b',
    ]);
});

test('filters by customer type, first registration date, and Subbrand', () => {
    const groups = groupCustomerContracts(contracts);
    const subBrandGroups = filterCustomerGroupsBySubBrand(groups, 'id:sub-2');

    assert.deepEqual(filterCustomerGroups(subBrandGroups, { type: 'new' }).map(({ key }) => key), [
        'id:id-2',
        'id:id-3',
    ]);
    assert.deepEqual(filterCustomerGroups(subBrandGroups, {
        fromDate: '2026-05-01',
        toDate: '2026-05-31',
    }).map(({ key }) => key), ['id:id-2', 'id:id-3']);
});

test('searches customer name, contract number, customer ID, and ID number', () => {
    const searchableContracts = [
        {
            _id: 'search-1',
            contractNumber: 'CONTRACT-100',
            status: 'activated',
            data: {
                customerId: 'ID-100',
                idNumber: 'NATIONAL-100',
                nameEn: 'Sok Dara',
            },
        },
        ...contracts,
    ];
    const groups = groupCustomerContracts(searchableContracts);

    assert.deepEqual(filterCustomerGroupsBySearch(groups, 'sok dara').map(({ key }) => key), ['id:id-100']);
    assert.deepEqual(filterCustomerGroupsBySearch(groups, 'CONTRACT-100').map(({ key }) => key), ['id:id-100']);
    assert.deepEqual(filterCustomerGroupsBySearch(groups, 'id-100').map(({ key }) => key), ['id:id-100']);
    assert.deepEqual(filterCustomerGroupsBySearch(groups, 'national-100').map(({ key }) => key), ['id:id-100']);
});

test('summarizes unique customers and counts Redeem devices awaiting unenrolment', () => {
    const summary = summarizeCustomerGroups(groupCustomerContracts(contracts));

    assert.deepEqual(summary, {
        totalCustomers: 3,
        newCustomers: 2,
        oldCustomers: 1,
        activeCustomers: 2,
        redeemCustomers: 1,
        redeemDevicesNotUnenroled: 1,
        lostCustomers: 2,
    });
});

test('counts one customer for a repeated ID across four contracts', () => {
    const repeatedCustomerContracts = Array.from({ length: 4 }, (_, index) => ({
        _id: `repeat-${index}`,
        status: 'activated',
        createdAt: `2026-0${index + 1}-05T00:00:00.000Z`,
        data: { customerId: 'ID-REPEATED', subBrand: 'Sub One', subBrandId: 'sub-1' },
    }));
    const summary = summarizeCustomerGroups(groupCustomerContracts(repeatedCustomerContracts));

    assert.equal(summary.totalCustomers, 1);
    assert.equal(summary.oldCustomers, 1);
    assert.equal(summary.newCustomers, 0);
});

test('excludes terminated contracts from customer and Redeem totals', () => {
    const groups = groupCustomerContracts([
        ...contracts,
        {
            _id: 'mistaken-contract',
            status: 'terminated',
            data: { customerId: 'ID-4', subBrand: 'Sub Three', subBrandId: 'sub-3' },
        },
    ]);

    assert.equal(groups.some(({ key }) => key === 'id:id-4'), false);
    assert.equal(summarizeCustomerGroups(groups).redeemCustomers, 1);
});

test('counts customers who return after a terminated contract as old', () => {
    const groups = groupCustomerContracts([
        {
            _id: 'returned-terminated',
            status: 'terminated',
            createdAt: '2025-01-05T00:00:00.000Z',
            data: { customerId: 'ID-RETURNED', subBrand: 'Sub One' },
        },
        {
            _id: 'returned-applicant',
            status: 'applicant',
            createdAt: '2026-01-05T00:00:00.000Z',
            data: { customerId: 'ID-RETURNED', subBrand: 'Sub One' },
        },
        {
            _id: 'first-time-applicant',
            status: 'applicant',
            createdAt: '2026-02-05T00:00:00.000Z',
            data: { customerId: 'ID-FIRST-TIME', subBrand: 'Sub One' },
        },
    ]);
    const summary = summarizeCustomerGroups(groups);

    assert.equal(groups.length, 2);
    assert.deepEqual(filterCustomerGroups(groups, { type: 'old' }).map(({ key }) => key), ['id:id-returned']);
    assert.deepEqual(filterCustomerGroups(groups, { type: 'new' }).map(({ key }) => key), ['id:id-first-time']);
    assert.equal(summary.oldCustomers, 1);
    assert.equal(summary.newCustomers, 1);
});

test('calculates age from supported birth date formats and rejects invalid or future dates', () => {
    const today = new Date(2026, 11, 3);

    assert.equal(getCustomerAge('04-12-2000', today), 25);
    assert.equal(getCustomerAge('2000-12-04', today), 25);
    assert.equal(getCustomerAge('04-12-2000', new Date(2026, 11, 2)), 25);
    assert.equal(getCustomerAge('04-12-2000', new Date(2026, 11, 4)), 26);
    assert.equal(getCustomerAge('31-02-2000', today), null);
    assert.equal(getCustomerAge('04-12-2027', today), null);
});

test('summarizes customers by Subbrand while retaining their cross-Subbrand customer cycle', () => {
    const rows = summarizeCustomerGroupsBySubBrand([
        ...contracts,
        {
            ...contracts[1],
            _id: 'old-other-subbrand',
            data: { ...contracts[1].data, subBrandId: 'sub-2', subBrand: 'Sub Two' },
        },
    ]);

    assert.deepEqual(rows.map(({ label, newCustomers, oldCustomers }) => (
        [label, newCustomers, oldCustomers]
    )), [
        ['Sub One', 0, 1],
        ['Sub Two', 2, 1],
    ]);
});
