import assert from 'node:assert/strict';
import test from 'node:test';
import { normalizeRelativePhones } from './relativePhones.js';

test('normalizes legacy relative phone strings into contact records', () => {
    assert.deepEqual(normalizeRelativePhones(['012 345 678']), [{
        name: '',
        phone: '012 345 678',
        relationship: '',
    }]);
});

test('preserves structured relative phone details', () => {
    assert.deepEqual(normalizeRelativePhones([{
        name: 'Sokha Chan',
        phone: '012 345 678',
        relationship: 'Parent',
    }]), [{
        name: 'Sokha Chan',
        phone: '012 345 678',
        relationship: 'Parent',
    }]);
});

test('returns no contact records for an empty value', () => {
    assert.deepEqual(normalizeRelativePhones(''), []);
});
