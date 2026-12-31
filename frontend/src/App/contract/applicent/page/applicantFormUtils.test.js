import assert from 'node:assert/strict';
import test from 'node:test';
import {
    computeCreateContractProgress,
    getAvailableHistoryServiceNameOptions,
    getHistoryServiceStatusOptions,
    getHistoryServiceEntriesForSave,
    hasIncompleteHistoryServiceEntries,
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

test('provides one blank History Service row when no services have been selected', () => {
    assert.deepEqual(normalizeHistoryServiceEntries([]), [
        { settingId: '', name: '', status: '', description: '', legacy: false },
    ]);
});

test('omits empty History Service rows and UI keys when saving selections', () => {
    assert.deepEqual(getHistoryServiceEntriesForSave([
        { settingId: 'service-1', name: 'Screen', status: 'Replaced', description: 'Original', rowId: 'row-1' },
        { settingId: '', name: '', status: '', description: '', rowId: 'row-2' },
    ]), [{
        settingId: 'service-1',
        name: 'Screen',
        status: 'Replaced',
        description: 'Original',
    }]);
});

test('shows each History Service name once and excludes selected names from other rows', () => {
    const services = [
        { _id: 'service-1', name: 'Screen replacement', status: 'Replaced' },
        { _id: 'service-2', name: 'Screen replacement', status: 'Damaged' },
        { _id: 'service-3', name: 'Battery replacement', status: 'Replaced' },
    ];
    const entries = [
        { settingId: 'service-1', name: 'Screen replacement', status: 'Replaced' },
        { settingId: '', name: '', legacy: false },
    ];

    assert.deepEqual(
        getAvailableHistoryServiceNameOptions(services, entries, 1).map(({ label }) => label),
        ['Battery replacement'],
    );
    assert.deepEqual(
        getAvailableHistoryServiceNameOptions(services, entries, 0).map(({ label }) => label),
        ['Screen replacement', 'Battery replacement'],
    );
});

test('lists statuses from separate History Service Status settings as well as legacy entries', () => {
    const services = [
        { _id: 'service-1', name: 'Screen replacement', status: 'Replaced' },
        { _id: 'service-2', name: 'Screen replacement', status: 'Damaged' },
        { _id: 'service-3', name: 'Battery replacement', status: 'Replaced' },
    ];
    const separateStatuses = [
        { _id: 'status-1', name: 'Original' },
        { _id: 'status-2', name: 'Repaired' },
    ];

    assert.deepEqual(
        getHistoryServiceStatusOptions(services, [{ name: 'Screen replacement', status: '' }], 0)
            .map(({ label }) => label),
        ['Replaced', 'Damaged'],
    );
    assert.deepEqual(
        getHistoryServiceStatusOptions([{ _id: 'name-1', name: 'Screen replacement' }], [{ name: 'Screen replacement', status: '' }], 0, separateStatuses)
            .map(({ label }) => label),
        ['Original', 'Repaired'],
    );
});

test('requires a Status selection for new History Service entries', () => {
    assert.equal(hasIncompleteHistoryServiceEntries([
        { name: 'Screen replacement', status: '' },
        { name: '', status: '' },
    ]), true);
    assert.equal(hasIncompleteHistoryServiceEntries([
        { name: 'Legacy note', status: '', legacy: true },
        { name: 'Screen replacement', status: 'Replaced' },
    ]), false);
});

test('validates optional card dates and rejects invalid or reversed ranges', () => {
    assert.equal(hasValidCardDateRange('', ''), true);
    assert.equal(hasValidCardDateRange('01-01-2025', ''), true);
    assert.equal(hasValidCardDateRange('01-01-2025', '01-01-2025'), true);
    assert.equal(hasValidCardDateRange('2025-01-02', '01-01-2025'), false);
    assert.equal(hasValidCardDateRange('31-02-2025', '01-03-2025'), false);
});

test('computes live contract form progress and section completion flags', () => {
    const empty = computeCreateContractProgress({});
    assert.equal(empty.percent, 0);
    assert.equal(empty.customerInfoComplete, false);
    assert.equal(empty.customerContactComplete, false);

    const partial = computeCreateContractProgress({
        nameEn: 'SOKHA',
        phones: ['012 345 678'],
        idType: 'National ID',
        currentProvince: 'Phnom Penh',
        product: 'iPhone',
        pawnPrice: '500',
        term: '3 Months',
        paymentMethod1: 'Wing',
        deviceModel: 'iPhone 15',
        imei: '123456789012345',
    });
    assert.equal(partial.percent, 100);
    assert.equal(partial.customerInfoComplete, true);
    assert.equal(partial.customerContactComplete, true);
    assert.equal(partial.customerAddressComplete, true);
    assert.equal(partial.contractComplete, true);
    assert.equal(partial.deviceComplete, true);
});

test('tracks Contact completion separately from Information', () => {
    const progress = computeCreateContractProgress({
        nameEn: 'SOKHA',
        idType: 'National ID',
    });

    assert.equal(progress.customerInfoComplete, true);
    assert.equal(progress.customerContactComplete, false);
});
