import assert from 'node:assert/strict';
import test from 'node:test';
import { getConfiguredNameDisplay } from './nameDisplay.js';

const names = [
    { name: 'Sok Dara', displayName: 'Dara', secureName: 'SD-01' },
    { name: 'Sok Lina', displayName: 'Lina', secureName: 'SL-02' },
];

test('resolves account name aliases to their configured display name', () => {
    assert.equal(getConfiguredNameDisplay('SD-01', names), 'Dara');
    assert.equal(getConfiguredNameDisplay('sok dara', names), 'Dara');
    assert.equal(getConfiguredNameDisplay('Dara', names), 'Dara');
});

test('returns no default when the account name is not uniquely linked to a Name', () => {
    assert.equal(getConfiguredNameDisplay('Unlisted Account', names), '');
    assert.equal(getConfiguredNameDisplay('Shared', [
        { name: 'First', displayName: 'First', secureName: 'Shared' },
        { name: 'Second', displayName: 'Second', secureName: 'Shared' },
    ]), '');
});
