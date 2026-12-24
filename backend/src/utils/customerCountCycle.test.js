import assert from 'node:assert/strict';
import test from 'node:test';
import { buildCustomerCountCycle } from './customerCountCycle.js';

test('keeps a customer count per brand while incrementing each customer cycle', () => {
  const metadata = buildCustomerCountCycle([
    { _id: 'first', status: 'activated', data: { brand: 'Brand A', customerId: 'customer-a' } },
    { _id: 'second', status: 'activated', data: { brand: 'Brand A', customerId: 'customer-b' } },
    { _id: 'third', status: 'activated', data: { brand: 'Brand A', customerId: 'customer-a' } },
    { _id: 'fourth', status: 'activated', data: { brand: 'Brand B', customerId: 'customer-a' } },
    { _id: 'fifth', status: 'activated', data: { brand: 'Brand B', customerId: 'customer-a' } },
  ]);

  assert.deepEqual(metadata.get('first'), { customerCount: 1, cycle: 1 });
  assert.deepEqual(metadata.get('second'), { customerCount: 2, cycle: 1 });
  assert.deepEqual(metadata.get('third'), { customerCount: 1, cycle: 2 });
  assert.deepEqual(metadata.get('fourth'), { customerCount: 1, cycle: 1 });
  assert.deepEqual(metadata.get('fifth'), { customerCount: 1, cycle: 2 });
});

test('ignores subbrands and normalizes brand and customer IDs', () => {
  const metadata = buildCustomerCountCycle([
    { _id: 'first', status: 'activated', data: { brand: ' Brand-A ', subBrand: 'Sub A', customerId: ' Customer-A ' } },
    { _id: 'second', status: 'activated', data: { brand: 'brand-a', subBrand: 'Sub B', customerId: 'customer-a' } },
    { _id: 'third', status: 'activated', data: { brand: 'Brand-A', customerId: 'customer-b' } },
    { _id: 'fourth', status: 'activated', data: { customerId: 'customer-c' } },
  ]);

  assert.deepEqual(metadata.get('first'), { customerCount: 1, cycle: 1 });
  assert.deepEqual(metadata.get('second'), { customerCount: 1, cycle: 2 });
  assert.deepEqual(metadata.get('third'), { customerCount: 2, cycle: 1 });
  assert.equal(metadata.has('fourth'), false);
});

test('does not count contracts that are not activated', () => {
  const metadata = buildCustomerCountCycle([
    { _id: 'pending', status: 'pending_schedule', data: { brand: 'Brand A', customerId: 'customer-a' } },
    { _id: 'active', status: 'activated', data: { brand: 'Brand A', customerId: 'customer-b' } },
  ]);

  assert.equal(metadata.has('pending'), false);
  assert.deepEqual(metadata.get('active'), { customerCount: 1, cycle: 1 });
});
