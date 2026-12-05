import test from 'node:test';
import assert from 'node:assert/strict';
import khmerAmountWords from './khmerAmountWords.js';

test('fractional amounts say dollars and cents without the whole-amount suffix', () => {
    assert.equal(khmerAmountWords('12.50'), 'ដប់ពីរដុល្លារ និងហាសិបសេន');
});

test('whole amounts say dollars only', () => {
    assert.equal(khmerAmountWords('12.00'), 'ដប់ពីរដុល្លារគត់');
    assert.equal(khmerAmountWords('12'), 'ដប់ពីរដុល្លារគត់');
});
