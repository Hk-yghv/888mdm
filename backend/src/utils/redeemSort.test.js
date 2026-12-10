import assert from 'node:assert/strict';
import test from 'node:test';
import { getRedeemSortTimestamp, sortRedeemedContracts } from './redeemSort.js';

test('uses the latest confirmed Paid off check date and time in Cambodia time', () => {
  const contract = {
    redemption: { requestedAt: '2026-12-01T00:00:00.000Z' },
    paymentSchedule: {
      rows: [
        {
          payments: [
            {
              kind: 'payoff',
              status: 'Paid',
              checkedDate: '2026-12-10',
              checkedTime: '12:15 PM',
            },
            {
              kind: 'payoff',
              status: 'Paid',
              checkedDate: '2026-12-11',
              checkedTime: '01:00 PM',
            },
            {
              kind: 'payoff',
              status: 'Pending Paid',
              checkedDate: '2026-12-20',
              checkedTime: '09:00 AM',
            },
          ],
        },
      ],
    },
  };

  assert.equal(
    new Date(getRedeemSortTimestamp(contract)).toISOString(),
    '2026-12-11T06:00:00.000Z',
  );
});

test('uses redeem request date when no confirmed Paid off exists', () => {
  const contract = {
    createdAt: '2026-12-03T00:00:00.000Z',
    redemption: {
      requestedAt: '2026-12-01T00:00:00.000Z',
      redeemedAt: '2026-12-02T00:00:00.000Z',
    },
    paymentSchedule: {
      rows: [{
        payments: [{
          kind: 'payoff',
          status: 'Pending Paid',
          checkedDate: '2026-12-10',
          checkedTime: '09:00 AM',
        }],
      }],
    },
  };

  assert.equal(getRedeemSortTimestamp(contract), Date.parse('2026-12-01T00:00:00.000Z'));
});

test('sorts Redeem records by Paid off date and deterministically breaks ties', () => {
  const contracts = [
    { _id: 'older', redemption: { requestedAt: '2026-12-01T00:00:00.000Z' } },
    { _id: 'newer', redemption: { requestedAt: '2026-12-03T00:00:00.000Z' } },
    { _id: 'same-date-lower-id', redemption: { requestedAt: '2026-12-03T00:00:00.000Z' } },
  ];

  assert.deepEqual(
    sortRedeemedContracts(contracts).map(({ _id }) => _id),
    ['same-date-lower-id', 'newer', 'older'],
  );
});

test('handles legacy schedule rows and payments with invalid shapes', () => {
  const contract = {
    createdAt: '2026-12-03T00:00:00.000Z',
    paymentSchedule: {
      rows: [null, {}, { payments: [null, 'invalid'] }],
    },
  };

  assert.equal(getRedeemSortTimestamp(contract), Date.parse(contract.createdAt));
});
