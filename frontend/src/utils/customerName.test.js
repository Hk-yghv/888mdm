import assert from 'node:assert/strict';
import test from 'node:test';
import { getCustomerNameFields } from './customerName.js';

test('maps manually entered English and Khmer names to their matching fields', () => {
    assert.deepEqual(getCustomerNameFields('  sok dara  '), { nameEn: 'SOK DARA' });
    assert.deepEqual(getCustomerNameFields('សុខ ដារ៉ា'), { nameKh: 'សុខ ដារ៉ា' });
});

test('does not interpret identifiers or mixed-script input as customer names', () => {
    assert.deepEqual(getCustomerNameFields('ID-1234567'), {});
    assert.deepEqual(getCustomerNameFields('Sok ដារ៉ា'), {});
});
