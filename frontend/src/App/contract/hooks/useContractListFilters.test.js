import test from 'node:test';
import assert from 'node:assert/strict';
import {
    getCurrentContractMonthRange,
    getInitialContractDateRange,
} from './useContractListFilters.js';

test('defaults the Approval date range to local today', () => {
    const range = getInitialContractDateRange(true, new Date(2026, 11, 3, 14, 30));

    assert.equal(range.start.getFullYear(), 2026);
    assert.equal(range.start.getMonth(), 11);
    assert.equal(range.start.getDate(), 3);
    assert.equal(range.end.getTime(), range.start.getTime());
});

test('leaves other contract list date ranges unset by default', () => {
    assert.equal(getInitialContractDateRange(false), null);
});

test('defaults the Redeem date range to the full local calendar month', () => {
    const range = getCurrentContractMonthRange(new Date(2026, 11, 10, 14, 30));

    assert.equal(range.start.getFullYear(), 2026);
    assert.equal(range.start.getMonth(), 11);
    assert.equal(range.start.getDate(), 1);
    assert.equal(range.end.getFullYear(), 2026);
    assert.equal(range.end.getMonth(), 11);
    assert.equal(range.end.getDate(), 31);
});

test('uses the correct final day for leap-year February', () => {
    const range = getCurrentContractMonthRange(new Date(2024, 1, 10));

    assert.equal(range.start.getDate(), 1);
    assert.equal(range.end.getDate(), 29);
});
