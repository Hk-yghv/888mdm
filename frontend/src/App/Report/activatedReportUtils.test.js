import test from 'node:test';
import assert from 'node:assert/strict';
import {
    filterActivatedContracts,
    getActivatedSubBrandKey,
    getLastSevenDaysRange,
    getLocalDateKey,
    getRequestedTerms,
    isActivatedReportContract,
    summarizeActivatedContracts,
} from './activatedReportUtils.js';

const contracts = [
    {
        _id: 'active',
        status: 'activated',
        data: { subBrand: 'North', subBrandId: 'sub-1', term: '6 Months', pawnPrice: '200' },
        paymentSchedule: { finalizedAt: '2026-03-10T12:00:00Z' },
    },
    {
        _id: 'redeemed',
        status: 'redeemed',
        data: { subBrand: 'North', subBrandId: 'sub-1', term: '6 Months', pawnPrice: '300' },
        paymentSchedule: { finalizedAt: '2026-03-20T12:00:00Z' },
    },
    {
        _id: 'pending-redeem',
        status: 'pending_redeem',
        data: { subBrand: 'South', subBrandId: 'sub-2', term: '12 Months', pawnPrice: 400 },
        paymentSchedule: { finalizedAt: '2026-04-02T12:00:00Z' },
    },
    { _id: 'not-activated', status: 'pending_schedule', paymentSchedule: { finalizedAt: '2026-03-15T12:00:00Z' } },
];

test('includes redeemed contracts in the activated report and applies status filters', () => {
    assert.deepEqual(filterActivatedContracts(contracts, { status: 'all' }).map(({ _id }) => _id), [
        'active', 'redeemed', 'pending-redeem',
    ]);
    assert.deepEqual(filterActivatedContracts(contracts, { status: 'activated' }).map(({ _id }) => _id), [
        'active', 'redeemed', 'pending-redeem',
    ]);
    assert.deepEqual(filterActivatedContracts(contracts, { status: 'redeemed' }).map(({ _id }) => _id), [
        'redeemed', 'pending-redeem',
    ]);
    assert.equal(isActivatedReportContract(contracts[3]), false);
});

test('filters by activation date and Subbrand', () => {
    assert.deepEqual(filterActivatedContracts(contracts, {
        fromDate: '2026-03-15',
        toDate: '2026-03-31',
        status: 'all',
        subBrand: 'id:sub-1',
    }).map(({ _id }) => _id), ['redeemed']);
    const legacyContract = {
        _id: 'legacy-date',
        status: 'activated',
        paymentSchedule: { finalizedAt: '15-03-2026' },
    };
    assert.deepEqual(filterActivatedContracts([legacyContract], {
        fromDate: '2026-03-15',
        toDate: '2026-03-15',
        status: 'all',
    }).map(({ _id }) => _id), ['legacy-date']);
    assert.equal(summarizeActivatedContracts([legacyContract]).rows[0].month, '2026-03');
    assert.equal(getActivatedSubBrandKey(contracts[0]), 'id:sub-1');
    assert.equal(getLocalDateKey(new Date(2026, 2, 15)), '2026-03-15');
    assert.equal(getLocalDateKey('2026-03-15'), '2026-03-15');
    assert.equal(getLocalDateKey('15-03-2026'), '2026-03-15');
    assert.equal(getLocalDateKey('15/03/2026'), '2026-03-15');
    assert.equal(getLocalDateKey('31-02-2026'), '');
    assert.equal(getLocalDateKey('2026-10-31T18:00:00.000Z'), '2026-11-01');
    assert.deepEqual(filterActivatedContracts([{
        _id: 'cambodia-midnight',
        status: 'activated',
        paymentSchedule: { finalizedAt: '2026-10-31T18:00:00.000Z' },
    }], {
        fromDate: '2026-11-01',
        toDate: '2026-11-01',
        status: 'all',
    }).map(({ _id }) => _id), ['cambodia-midnight']);
});

test('filters activation contracts by Requested Term and lists available terms', () => {
    assert.deepEqual(filterActivatedContracts(contracts, {
        requestedTerm: '6 Months',
    }).map(({ _id }) => _id), ['active', 'redeemed']);
    assert.deepEqual(getRequestedTerms(contracts), ['6 Months', '12 Months']);
});

test('keeps the existing seven-calendar-day default date range', () => {
    const range = getLastSevenDaysRange(new Date('2026-01-03T12:00:00.000Z'));

    assert.equal(range.fromDate, '2025-12-28');
    assert.equal(range.toDate, '2026-01-03');
});

test('summarizes requested loan amounts by Subbrand and term', () => {
    const summary = summarizeActivatedContracts(contracts.slice(0, 3));

    assert.equal(summary.totalCount, 3);
    assert.equal(summary.activatedCount, 1);
    assert.equal(summary.redeemCount, 2);
    assert.equal(summary.totalLoanAmount, 900);
    assert.deepEqual(summary.rows.map(({ month, subBrand, term, contracts: count }) => [month, subBrand, term, count]), [
        ['2026-03', 'North', '6 Months', 2],
        ['2026-04', 'South', '12 Months', 1],
    ]);
});

test('groups each Subbrand once per activation month with separate requested-term rows', () => {
    const additionalTermContract = {
        ...contracts[0],
        _id: 'active-other-term',
        data: { ...contracts[0].data, term: '12 Months', pawnPrice: '500' },
        paymentSchedule: { finalizedAt: '2026-03-11T12:00:00Z' },
    };
    const summary = summarizeActivatedContracts([...contracts.slice(0, 3), additionalTermContract]);

    assert.equal(summary.monthGroups.length, 2);
    assert.equal(summary.monthGroups[0].month, '2026-03');
    assert.equal(summary.monthGroups[0].subBrands.length, 1);
    assert.deepEqual(
        summary.monthGroups[0].subBrands[0].terms.map(({ term }) => term),
        ['6 Months', '12 Months'],
    );
    assert.equal(summary.monthGroups[0].subBrands[0].terms[0].contracts, 2);
});
