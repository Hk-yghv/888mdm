import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateTargetPeriods, getTargetPeriodKey } from './targetMetrics.js';

test('groups target metrics by day and marks completed periods', () => {
  const periods = calculateTargetPeriods({
    startDate: '2026-12-01',
    metric: 'device',
    goal: 2,
    period: 'day',
    expiredDate: '',
  }, {
    '2026-12-01': { devices: 2 },
    '2026-12-02': { devices: 1 },
  }, '2026-12-02');

  assert.deepEqual(periods, [
    { period: '2026-12-01', actual: 2, goal: 2, completed: true },
    { period: '2026-12-02', actual: 1, goal: 2, completed: false },
  ]);
});

test('sums money and counts unique customers within monthly target periods', () => {
  const moneyPeriods = calculateTargetPeriods({
    startDate: '2026-12-15',
    metric: 'money',
    goal: 150,
    period: 'month',
    expiredDate: '',
  }, {
    '2026-12-15': { amount: 100 },
    '2026-12-16': { amount: 50 },
  }, '2026-12-16');
  assert.deepEqual(moneyPeriods, [
    { period: '2026-12', actual: 150, goal: 150, completed: true },
  ]);

  const periods = calculateTargetPeriods({
    startDate: '2026-12-15',
    metric: 'customer',
    goal: 2,
    period: 'month',
    expiredDate: '',
  }, {
    '2026-12-15': { amount: 100, customers: ['C-1', 'C-2'] },
    '2026-12-16': { amount: 50, customers: ['C-2'] },
    '2027-01-01': { amount: 75, customers: ['C-3'] },
  }, '2027-01-01');

  assert.deepEqual(periods, [
    { period: '2026-12', actual: 2, goal: 2, completed: true },
    { period: '2027-01', actual: 1, goal: 2, completed: false },
  ]);
  assert.equal(getTargetPeriodKey('2027-01-01', 'year'), '2027');
});

test('stops counting at the expired date and omits future periods', () => {
  const periods = calculateTargetPeriods({
    startDate: '2026-12-01',
    metric: 'money',
    goal: 10,
    period: 'month',
    expiredDate: '2026-12-10',
  }, {
    '2026-12-09': { amount: 6 },
    '2026-12-11': { amount: 100 },
    '2027-01-01': { amount: 100 },
  }, '2027-01-10');

  assert.deepEqual(periods, [
    { period: '2026-12', actual: 6, goal: 10, completed: false },
  ]);
});
