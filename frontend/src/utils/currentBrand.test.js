import test from 'node:test';
import assert from 'node:assert/strict';
import {
    filterCurrentBrandRecords,
    getCurrentBrandName,
    isCurrentBrandRecord,
    setCurrentBrandContext,
    subscribeCurrentBrandContext,
} from './currentBrand.js';

test('matches populated and unpopulated records only to the active Brand', () => {
    assert.equal(isCurrentBrandRecord({ brandId: { _id: 'brand-a' } }, 'brand-a'), true);
    assert.equal(isCurrentBrandRecord({ brandId: 'brand-a' }, 'brand-a'), true);
    assert.equal(isCurrentBrandRecord({ brandId: { _id: 'brand-b' } }, 'brand-a'), false);
    assert.equal(isCurrentBrandRecord({ brandId: 'brand-a' }, ''), false);
});

test('filters options to the active Brand', () => {
    const records = [
        { _id: 'one', brandId: 'brand-a' },
        { _id: 'two', brandId: 'brand-b' },
    ];

    assert.deepEqual(filterCurrentBrandRecords(records, 'brand-a'), [records[0]]);
});

test('notifies subscribers when the active Brand name changes', () => {
    let updateCount = 0;
    const unsubscribe = subscribeCurrentBrandContext(() => { updateCount += 1; });

    setCurrentBrandContext('brand-a', '', 'Brand A');
    unsubscribe();

    assert.equal(getCurrentBrandName(), 'Brand A');
    assert.equal(updateCount, 1);
    setCurrentBrandContext('', '', '');
});
