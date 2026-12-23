import assert from 'node:assert/strict';
import test from 'node:test';
import {
    computeIncomeBreakdownTotal,
    getEntryOtherRows,
    hydrateIncomeBreakdown,
    summarizeBusinessEntries,
    validateIncomeForm,
} from './businessIncomeUtils.js';

test('auto-sums all Business Income fields including dynamic other items', () => {
    const total = computeIncomeBreakdownTotal({
        currency: 'USD',
        principal: '100',
        interest: '25.5',
        latePenalty: '5',
        nonCompliancePenalty: '',
        systemFee: '2.25',
        otherItems: [
            { name: 'សេវាបន្ថែម', amount: '10.15' },
            { name: 'កម្រៃឯកសារ', amount: '5' },
        ],
    });
    assert.equal(total, 147.9);
});

test('validates other item name/amount pairs and KHR integers', () => {
    const missingName = validateIncomeForm({
        currency: 'USD',
        principal: '10',
        otherItems: [{ name: '', amount: '5' }],
    });
    assert.ok(missingName.error);

    const fractionalKhr = validateIncomeForm({
        currency: 'KHR',
        interest: '1500.5',
        otherItems: [],
    });
    assert.ok(fractionalKhr.error);

    const valid = validateIncomeForm({
        currency: 'USD',
        principal: '50',
        interest: '12.34',
        latePenalty: '',
        nonCompliancePenalty: '',
        systemFee: '3.1',
        otherItems: [
            { name: 'ផ្សេងៗ ១', amount: '4.56' },
            { name: '', amount: '' },
        ],
    });
    assert.equal(valid.error, '');
    assert.equal(valid.values.amount, 70);
    assert.deepEqual(valid.values.otherItems, [{ name: 'ផ្សេងៗ ១', amount: 4.56 }]);
});

test('hydrates legacy records and normalizes table rows for other items', () => {
    const legacy = hydrateIncomeBreakdown({ amount: 85, otherItems: [] });
    assert.deepEqual(legacy.otherItems, [{ name: 'ចំណូលចាស់', amount: '85' }]);

    assert.deepEqual(getEntryOtherRows({ otherItems: [] }), [{ name: '', amount: null }]);
    assert.equal(getEntryOtherRows({ otherItems: [{ name: 'A', amount: 5 }, { name: 'B', amount: 10 }] }).length, 2);
});

test('summarizes business expense and income entries per currency', () => {
    const summary = summarizeBusinessEntries([
        {
            currency: 'USD',
            amount: 165.5,
            principal: 100,
            interest: 50,
            latePenalty: 5.5,
            nonCompliancePenalty: 0,
            systemFee: 2,
            otherItems: [{ name: 'Other 1', amount: 8 }],
        },
        {
            currency: 'KHR',
            amount: 200000,
            principal: 150000,
            interest: 50000,
            latePenalty: 0,
            nonCompliancePenalty: 0,
            systemFee: 0,
            otherItems: [],
        },
    ]);

    assert.deepEqual(summary.activeCurrencies, ['USD', 'KHR']);
    assert.deepEqual(summary.totals.amount, { USD: 165.5, KHR: 200000 });
    assert.deepEqual(summary.totals.principal, { USD: 100, KHR: 150000 });
    assert.deepEqual(summary.totals.other, { USD: 8, KHR: 0 });
});
