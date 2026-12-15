import assert from 'node:assert/strict';
import test from 'node:test';
import { buildCustomerCountCycle } from './customerCountCycle.js';

test('keeps a customer count per brand while incrementing each customer cycle', () => {
  const metadata = buildCustomerCountCycle([
    { _id: 'first', data: { brand: 'Brand A', customerId: 'customer-a' } },
    { _id: 'second', data: { brand: 'Brand A', customerId: 'customer-b' } },
    { _id: 'third', data: { brand: 'Brand A', customerId: 'customer-a' } },
    { _id: 'fourth', data: { brand: 'Brand B', customerId: 'customer-a' } },
    { _id: 'fifth', data: { brand: 'Brand B', customerId: 'customer-a' } },
  ]);

  assert.deepEqual(metadata.get('first'), { customerCount: 1, cycle: 1 });
  assert.deepEqual(metadata.get('second'), { customerCount: 2, cycle: 1 });
  assert.deepEqual(metadata.get('third'), { customerCount: 1, cycle: 2 });
  assert.deepEqual(metadata.get('fourth'), { customerCount: 1, cycle: 1 });
  assert.deepEqual(metadata.get('fifth'), { customerCount: 1, cycle: 2 });
});

test('ignores subbrands and normalizes brand and customer IDs', () => {
  const metadata = buildCustomerCountCycle([
    { _id: 'first', data: { brand: ' Brand-A ', subBrand: 'Sub A', customerId: ' Customer-A ' } },
    { _id: 'second', data: { brand: 'brand-a', subBrand: 'Sub B', customerId: 'customer-a' } },
    { _id: 'third', data: { brand: 'Brand-A', customerId: 'customer-b' } },
    { _id: 'fourth', data: { customerId: 'customer-c' } },
  ]);

  assert.deepEqual(metadata.get('first'), { customerCount: 1, cycle: 1 });
  assert.deepEqual(metadata.get('second'), { customerCount: 1, cycle: 2 });
  assert.deepEqual(metadata.get('third'), { customerCount: 2, cycle: 1 });
  assert.equal(metadata.has('fourth'), false);
});
