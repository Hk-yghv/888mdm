import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildListSearch,
  executeListQuery,
  formatListResponse,
  getMaxListOrderNumber,
  parseListPagination,
} from './listPagination.js';

test('parses bounded list pagination and ignores legacy requests', () => {
  assert.equal(parseListPagination({}), null);
  assert.deepEqual(parseListPagination({ paginate: 'true', page: '3', limit: '25' }), {
    page: 3,
    limit: 25,
    skip: 50,
  });
});

test('rejects invalid list page and page size values', () => {
  for (const query of [
    { paginate: 'true', page: '0', limit: '10' },
    { paginate: 'true', page: '1.5', limit: '10' },
    { paginate: 'true', page: '1', limit: '0' },
    { paginate: 'true', page: '1', limit: '501' },
  ]) {
    assert.throws(() => parseListPagination(query), { status: 400 });
  }
});

test('applies database skip and limit and reports total count', async () => {
  const calls = [];
  const query = {
    skip(value) { calls.push(['skip', value]); return this; },
    limit(value) { calls.push(['limit', value]); return this; },
    lean() { return this; },
    exec: async () => [{ _id: 'record-3' }],
  };
  const model = { countDocuments: async () => 26 };
  const pagination = parseListPagination({ paginate: 'true', page: '2', limit: '25' });
  const result = await executeListQuery(query, model, {}, pagination);
  assert.deepEqual(calls, [['skip', 25], ['limit', 25]]);
  assert.deepEqual(formatListResponse('records', result), {
    records: [{ _id: 'record-3' }],
    page: 2,
    limit: 25,
    totalCount: 26,
  });
});

test('escapes search text and builds a field OR filter', () => {
  assert.deepEqual(buildListSearch('a+b', ['name', 'code']), {
    $or: [
      { name: /a\+b/i },
      { code: /a\+b/i },
    ],
  });
  assert.equal(buildListSearch('  ', ['name']), null);
});

test('reads the maximum positive safe order number for a list scope', async () => {
  const calls = [];
  const query = {
    sort(value) { calls.push(['sort', value]); return this; },
    select(value) { calls.push(['select', value]); return this; },
    lean() { return this; },
    exec: async () => ({ orderNum: 12 }),
  };
  const model = { findOne(filter) { calls.push(['filter', filter]); return query; } };
  assert.equal(await getMaxListOrderNumber(model, { brandId: 'brand-1' }), 12);
  assert.deepEqual(calls, [
    ['filter', { brandId: 'brand-1', orderNum: { $type: 'number' } }],
    ['sort', { orderNum: -1, _id: -1 }],
    ['select', 'orderNum'],
  ]);
});
