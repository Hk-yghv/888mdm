import assert from 'node:assert/strict';
import test from 'node:test';
import { mergeContractChanges } from './contractChanges.js';

const cursor = '2026-12-05T05:00:00.000Z';

test('merges updated rows and removes rows that no longer match the list', () => {
    const current = [
        { _id: 'existing', createdAt: '2026-12-05T04:00:00.000Z', status: 'pending' },
        { _id: 'removed', createdAt: '2026-12-05T03:00:00.000Z', status: 'pending' },
    ];

    const result = mergeContractChanges(current, {
        contracts: [{ _id: 'existing', createdAt: current[0].createdAt, status: 'approved' }],
        removedIds: ['removed'],
    }, { page: 1, limit: 10, cursor });

    assert.deepEqual(result, [
        { _id: 'existing', createdAt: current[0].createdAt, status: 'approved' },
    ]);
});

test('adds only newly created rows on the first page', () => {
    const current = [{ _id: 'old', createdAt: '2026-12-05T04:00:00.000Z' }];
    const changes = {
        contracts: [
            { _id: 'new', createdAt: '2026-12-05T05:01:00.000Z' },
            { _id: 'older', createdAt: '2026-12-05T04:30:00.000Z' },
        ],
        removedIds: [],
    };

    assert.deepEqual(
        mergeContractChanges(current, changes, { page: 1, limit: 10, cursor }).map(({ _id }) => _id),
        ['new', 'old'],
    );
    assert.deepEqual(
        mergeContractChanges([], changes, { page: 2, limit: 10, cursor }),
        [],
    );
});
