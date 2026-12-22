import test from 'node:test';
import assert from 'node:assert/strict';
import { sortActivatedContracts } from './activatedContractSort.js';

test('sorts Activated contracts by latest paid date and time first', () => {
  const contracts = [
    { _id: 'early', disbursement: { date: '01-12-2026', time: '10:00 AM' } },
    { _id: 'late', disbursement: { date: '03-12-2026', time: '09:00 AM' } },
    { _id: 'laterSameDay', disbursement: { date: '03-12-2026', time: '02:00 PM' } },
    { _id: 'unpaid', createdAt: '2026-12-22T00:00:00Z' },
  ];

  assert.deepEqual(
    sortActivatedContracts(contracts).map(({ _id }) => _id),
    ['laterSameDay', 'late', 'early', 'unpaid'],
  );
});
