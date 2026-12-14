import assert from 'node:assert/strict';
import test from 'node:test';
import {
    hasValidCardDateRange,
    normalizeHistoryServiceEntries,
} from './applicantFormUtils.js';

test('preserves legacy History Service text as a selectable saved entry', () => {
    assert.deepEqual(normalizeHistoryServiceEntries('Screen replaced'), [{
        settingId: 'legacy-0',
        name: 'Screen replaced',
        status: '',
        description: '',
        legacy: true,
    }]);
});

test('normalizes selected History Service snapshots and ignores invalid entries', () => {
    assert.deepEqual(normalizeHistoryServiceEntries([
        { settingId: 'service-1', name: 'Screen', status: 'Replaced', description: 'Original screen' },
        null,
        'Battery',
    ]), [
        { settingId: 'service-1', name: 'Screen', status: 'Replaced', description: 'Original screen', legacy: false },
        { settingId: 'legacy-2', name: 'Battery', status: '', description: '', legacy: true },
    ]);
});

test('validates optional card dates and rejects invalid or reversed ranges', () => {
    assert.equal(hasValidCardDateRange('', ''), true);
    assert.equal(hasValidCardDateRange('01-01-2025', ''), true);
    assert.equal(hasValidCardDateRange('01-01-2025', '01-01-2025'), true);
    assert.equal(hasValidCardDateRange('2025-01-02', '01-01-2025'), false);
    assert.equal(hasValidCardDateRange('31-02-2025', '01-03-2025'), false);
});
