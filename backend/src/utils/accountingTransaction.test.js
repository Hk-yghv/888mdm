import assert from 'node:assert/strict';
import test from 'node:test';
import {
  isValidTransactionDate,
  isValidTransactionTime,
  normalizeAccountingTransaction,
} from './accountingTransaction.js';

test('validates accounting transaction dates without accepting calendar overflow', () => {
  assert.equal(isValidTransactionDate('2026-12-11'), true);
  assert.equal(isValidTransactionDate('2026-02-30'), false);
  assert.equal(isValidTransactionDate('11-12-2026'), false);
});

test('validates 24-hour transaction times', () => {
  assert.equal(isValidTransactionTime('00:00'), true);
  assert.equal(isValidTransactionTime('23:59'), true);
  assert.equal(isValidTransactionTime('24:00'), false);
  assert.equal(isValidTransactionTime('9:05'), false);
});

test('normalizes receipt data and rounds amounts to cents', () => {
  assert.deepEqual(normalizeAccountingTransaction({
    date: '2026-12-11',
    time: '15:30',
    type: 'income',
    fromAccount: '  Cash box  ',
    toAccount: '  Main office  ',
    amount: '125.678',
    account: ' Cash ',
    description: '  Monthly payment ',
    reference: '',
    receiptNumber: 'ignored-client-value',
  }), {
    date: '2026-12-11',
    time: '15:30',
    type: 'income',
    currency: 'USD',
    fromAccount: 'Cash box',
    toAccount: 'Main office',
    amount: 125.68,
    account: 'Cash',
    description: 'Monthly payment',
    reference: '',
  });
});

test('maps legacy customer values to the new From Account field', () => {
  const result = normalizeAccountingTransaction({
    date: '2026-12-11',
    time: '08:05',
    type: 'expense',
    currency: 'KHR',
    customer: 'Old source account',
    amount: 10,
    description: 'Legacy transaction',
  });
  assert.equal(result.fromAccount, 'Old source account');
  assert.equal(result.toAccount, '');
  assert.equal(result.currency, 'KHR');
});

test('rejects invalid transaction types, amounts, and currencies', () => {
  const valid = {
    date: '2026-12-11',
    time: '15:30',
    type: 'expense',
    currency: 'USD',
    amount: 10,
    description: 'Office supplies',
  };
  for (const patch of [
    { type: 'transfer' },
    { currency: 'EUR' },
    { time: '24:00' },
    { amount: 0 },
    { amount: 0.001 },
    { amount: 'invalid' },
  ]) {
    assert.throws(() => normalizeAccountingTransaction({ ...valid, ...patch }), { status: 400 });
  }
});

test('allows an empty receipt description', () => {
  const result = normalizeAccountingTransaction({
    date: '2026-12-11',
    time: '15:30',
    type: 'income',
    currency: 'USD',
    amount: 10,
    description: ' ',
  });
  assert.equal(result.description, '');
});

test('requires whole-number amounts for Khmer Riel', () => {
  const valid = {
    date: '2026-12-11',
    time: '15:30',
    type: 'income',
    currency: 'KHR',
    amount: 1000,
    description: 'Cash deposit',
  };
  assert.equal(normalizeAccountingTransaction(valid).amount, 1000);
  assert.throws(() => normalizeAccountingTransaction({ ...valid, amount: 1000.5 }), { status: 400 });
});
