import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import test from 'node:test';
import { createTtlCache, responseCache } from './responseCache.js';

function createRequest({
  method = 'GET',
  url = '/api/contracts?paginate=true&stage=applicant',
  accountId = 'cache-test-account',
  brandId = 'cache-test-brand',
  subBrandId = 'cache-test-subbrand',
  allSubBrands = false,
  permissions = {},
  headers = {},
} = {}) {
  const parsedUrl = new URL(url, 'http://localhost');
  return {
    method,
    originalUrl: url,
    path: parsedUrl.pathname,
    query: Object.fromEntries(parsedUrl.searchParams),
    account: { _id: accountId, permissions },
    brandId,
    subBrandId,
    allSubBrands,
    isSuperAdmin: false,
    get: (name) => headers[name.toLowerCase()] || '',
  };
}

function createResponse() {
  const response = new EventEmitter();
  response.statusCode = 200;
  response.headers = {};
  response.setHeader = (name, value) => { response.headers[name] = value; };
  response.status = (code) => {
    response.statusCode = code;
    return response;
  };
  response.type = () => response;
  response.send = (body) => {
    response.body = body;
    return response;
  };
  response.json = (body) => {
    response.body = body;
    return response;
  };
  return response;
}

function readThroughCache(request, value) {
  const response = createResponse();
  let databaseCalls = 0;
  responseCache(request, response, () => {
    databaseCalls += 1;
    response.json(value);
  });
  return { response, databaseCalls };
}

test('expires entries after their TTL', () => {
  let now = 100;
  const cache = createTtlCache({ ttlMs: 20, now: () => now });
  cache.set('query', { result: 1 });

  assert.deepEqual(cache.get('query'), { result: 1 });
  now = 121;
  assert.equal(cache.get('query'), undefined);
  assert.equal(cache.size, 0);
});

test('evicts the least recently used entry when full', () => {
  const cache = createTtlCache({ maxEntries: 2 });
  cache.set('first', 1);
  cache.set('second', 2);
  assert.equal(cache.get('first'), 1);
  cache.set('third', 3);

  assert.equal(cache.get('first'), 1);
  assert.equal(cache.get('second'), undefined);
  assert.equal(cache.get('third'), 3);
});

test('does not store entries larger than its per-entry budget', () => {
  const cache = createTtlCache({ maxEntryBytes: 8 });
  cache.set('large', { value: 'too large' });

  assert.equal(cache.get('large'), undefined);
  assert.equal(cache.size, 0);
});

test('serves a cached paginated response only to the same account and tenant', () => {
  const accountId = `cache-test-${Date.now()}`;
  const request = createRequest({ accountId });
  const first = readThroughCache(request, { contracts: ['first'] });
  const repeated = readThroughCache(request, { contracts: ['second'] });
  const otherAccount = readThroughCache(
    createRequest({ accountId: `${accountId}-other` }),
    { contracts: ['other'] },
  );

  assert.equal(first.response.headers['X-Response-Cache'], 'MISS');
  assert.equal(repeated.response.headers['X-Response-Cache'], 'HIT');
  assert.deepEqual(JSON.parse(repeated.response.body), { contracts: ['first'] });
  assert.equal(otherAccount.response.headers['X-Response-Cache'], 'MISS');
});

test('does not reuse a single-Subbrand response for an all-Subbrand selection', () => {
  const accountId = `cache-subbrand-scope-test-${Date.now()}`;
  const singleSubBrand = createRequest({ accountId });
  const allSubBrands = createRequest({ accountId, allSubBrands: true });

  readThroughCache(singleSubBrand, { contracts: ['single'] });
  const combined = readThroughCache(allSubBrands, { contracts: ['combined'] });

  assert.equal(combined.response.headers['X-Response-Cache'], 'MISS');
  assert.deepEqual(combined.response.body, { contracts: ['combined'] });
});

test('does not reuse an all-brand response after the Account permission changes', () => {
  const accountId = `cache-permission-test-${Date.now()}`;
  const url = '/api/names?includeAllBrands=true';
  const before = createRequest({
    accountId,
    url,
    permissions: { '/settings/name/list': { read: true } },
  });
  const after = createRequest({
    accountId,
    url,
    permissions: { '/settings/name/list': { read: false } },
  });
  readThroughCache(before, { names: ['cross-brand'] });
  const changedPermission = readThroughCache(after, { names: ['scoped'] });

  assert.equal(changedPermission.response.headers['X-Response-Cache'], 'MISS');
  assert.deepEqual(changedPermission.response.body, { names: ['scoped'] });
});

test('invalidates cached responses after a successful write', () => {
  const accountId = `cache-write-test-${Date.now()}`;
  const request = createRequest({ accountId });
  readThroughCache(request, { contracts: ['before-write'] });

  const writeResponse = createResponse();
  responseCache(createRequest({ method: 'POST', accountId }), writeResponse, () => {});
  writeResponse.emit('finish');

  const afterWrite = readThroughCache(request, { contracts: ['after-write'] });
  assert.equal(afterWrite.response.headers['X-Response-Cache'], 'MISS');
  assert.deepEqual(afterWrite.response.body, { contracts: ['after-write'] });
});

test('does not repopulate the cache with an in-flight response from before a write', () => {
  const accountId = `cache-race-test-${Date.now()}`;
  const request = createRequest({ accountId });
  const inFlightResponse = createResponse();
  responseCache(request, inFlightResponse, () => {});

  const writeResponse = createResponse();
  responseCache(createRequest({ method: 'POST', accountId }), writeResponse, () => {});
  writeResponse.emit('finish');
  inFlightResponse.json({ contracts: ['stale'] });

  const afterWrite = readThroughCache(request, { contracts: ['fresh'] });
  assert.equal(afterWrite.response.headers['X-Response-Cache'], 'MISS');
  assert.deepEqual(afterWrite.response.body, { contracts: ['fresh'] });
});

test('refreshes a cached response when the request asks to bypass cache', () => {
  const accountId = `cache-bypass-test-${Date.now()}`;
  const request = createRequest({ accountId });
  readThroughCache(request, { contracts: ['old'] });

  const refresh = readThroughCache(
    createRequest({ accountId, headers: { 'cache-control': 'no-cache' } }),
    { contracts: ['fresh'] },
  );
  const repeated = readThroughCache(request, { contracts: ['newer'] });

  assert.equal(refresh.response.headers['X-Response-Cache'], 'MISS');
  assert.equal(repeated.response.headers['X-Response-Cache'], 'HIT');
  assert.deepEqual(JSON.parse(repeated.response.body), { contracts: ['fresh'] });
});
