import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildContractMenuCountFilter,
  getCambodiaDayBounds,
} from './contractMenuCounts.js';

test('Cambodia day bounds start and end at midnight Cambodia time', () => {
  const previousDay = getCambodiaDayBounds(new Date('2026-12-31T16:59:59.999Z'));
  const { start, end } = getCambodiaDayBounds(new Date('2026-12-31T17:00:00.000Z'));

  assert.equal(previousDay.start.toISOString(), '2026-12-30T17:00:00.000Z');
  assert.equal(previousDay.end.toISOString(), '2026-12-31T17:00:00.000Z');
  assert.equal(start.toISOString(), '2026-12-31T17:00:00.000Z');
  assert.equal(end.toISOString(), '2027-01-01T17:00:00.000Z');
});

test('contract menu count filter matches page entry time and legacy updated time', () => {
  const start = new Date('2026-12-31T17:00:00.000Z');
  const end = new Date('2027-01-01T17:00:00.000Z');
  const stageFilter = { status: 'applicant' };

  assert.deepEqual(
    buildContractMenuCountFilter({ stageFilter, pageKey: 'applicant', start, end }),
    {
      $and: [
        stageFilter,
        {
          $or: [
            { 'pageEnteredAt.applicant': { $gte: start, $lt: end } },
            {
              $and: [
                { 'pageEnteredAt.applicant': { $exists: false } },
                { updatedAt: { $gte: start, $lt: end } },
              ],
            },
          ],
        },
      ],
    },
  );
});

test('contract menu count filter supports a legacy page-entry timestamp field', () => {
  const start = new Date('2026-12-31T17:00:00.000Z');
  const end = new Date('2027-01-01T17:00:00.000Z');
  const filter = buildContractMenuCountFilter({
    stageFilter: { status: 'applicant' },
    pageKey: 'applicant',
    fallbackPath: 'createdAt',
    start,
    end,
  });

  assert.deepEqual(filter.$and[1].$or[1].$and[1], {
    createdAt: { $gte: start, $lt: end },
  });
});
