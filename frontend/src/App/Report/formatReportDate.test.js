import assert from 'node:assert/strict';
import test from 'node:test';
import formatReportDate from './formatReportDate.js';

test('formats report dates as dd-Mmm-yy', () => {
    assert.equal(formatReportDate('2026-12-22'), '22-Dec-26');
    assert.equal(formatReportDate('2026-12-22T00:00:00.000Z'), '22-Dec-26');
    assert.equal(formatReportDate('22/12/2026'), '22-Dec-26');
});

test('returns an empty value for missing or invalid dates', () => {
    assert.equal(formatReportDate(''), '');
    assert.equal(formatReportDate('31-02-2026'), '');
});
