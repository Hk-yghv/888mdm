import assert from 'node:assert/strict';
import { afterEach, beforeEach, test } from 'node:test';
import { apiRequest, clearPaginatedRequestCache } from './apiClient.js';

let fetchCalls;
let originalFetch;

function successfulResponse(payload) {
    return {
        ok: true,
        status: 200,
        json: async () => payload,
        headers: { get: () => null },
    };
}

beforeEach(() => {
    fetchCalls = [];
    originalFetch = globalThis.fetch;
    clearPaginatedRequestCache();
    globalThis.fetch = async (url, options) => {
        fetchCalls.push({ url, options });
        return successfulResponse({ call: fetchCalls.length, rows: [] });
    };
});

afterEach(() => {
    globalThis.fetch = originalFetch;
    clearPaginatedRequestCache();
});

test('reuses each paginated query and keeps page sizes in separate cache entries', async () => {
    const pageOfTen = '/settings?paginate=true&page=1&limit=10';
    const first = await apiRequest(pageOfTen);
    await apiRequest('/settings?paginate=true&page=1&limit=500');
    const revisited = await apiRequest(pageOfTen);

    assert.equal(fetchCalls.length, 2);
    assert.equal(revisited.call, first.call);
});

test('successful writes invalidate cached pages and forced refresh replaces the cached response', async () => {
    const page = '/settings?paginate=true&page=1&limit=10';
    const initial = await apiRequest(page);
    await apiRequest('/settings/123', { method: 'PUT', body: '{}' });
    const afterWrite = await apiRequest(page);
    const manuallyRefreshed = await apiRequest(page, {
        cacheMode: 'reload',
        headers: { 'Cache-Control': 'no-cache' },
    });
    const revisited = await apiRequest(page);

    assert.equal(afterWrite.call, initial.call + 2);
    assert.equal(revisited.call, manuallyRefreshed.call);
    assert.equal(fetchCalls.length, 4);
});

test('returns a copy so callers cannot mutate the cached page', async () => {
    const page = '/settings?paginate=true&page=1&limit=10';
    const first = await apiRequest(page);
    first.rows.push({ id: 'local-only' });
    const revisited = await apiRequest(page);

    assert.deepEqual(revisited.rows, []);
    assert.equal(fetchCalls.length, 1);
});

test('does not keep a failed paginated request in the cache', async () => {
    globalThis.fetch = async () => {
        fetchCalls.push({});
        if (fetchCalls.length === 1) throw new TypeError('Network unavailable');
        return successfulResponse({ call: fetchCalls.length });
    };
    const page = '/settings?paginate=true&page=1&limit=10';

    await assert.rejects(apiRequest(page), /Network unavailable/);
    const retried = await apiRequest(page);

    assert.equal(fetchCalls.length, 2);
    assert.equal(retried.call, 2);
});

test('keeps the previous page cached when a forced refresh fails', async () => {
    const page = '/settings?paginate=true&page=1&limit=10';
    const initial = await apiRequest(page);
    globalThis.fetch = async () => {
        fetchCalls.push({});
        throw new TypeError('Refresh failed');
    };

    await assert.rejects(apiRequest(page, { cacheMode: 'reload' }), /Refresh failed/);
    const revisited = await apiRequest(page);

    assert.equal(revisited.call, initial.call);
});

test('deduplicates simultaneous requests for the same page', async () => {
    let resolveFetch;
    globalThis.fetch = async (url, options) => {
        fetchCalls.push({ url, options });
        await new Promise((resolve) => { resolveFetch = resolve; });
        return successfulResponse({ call: fetchCalls.length });
    };
    const page = '/settings?paginate=true&page=2&limit=10';
    const firstRequest = apiRequest(page);
    const secondRequest = apiRequest(page);
    await Promise.resolve();
    resolveFetch();
    await Promise.all([firstRequest, secondRequest]);

    assert.equal(fetchCalls.length, 1);
});

test('retries a list request if a write completes while the request is in flight', async () => {
    let resolveInitialList;
    globalThis.fetch = async (url, options) => {
        fetchCalls.push({ url, options });
        const call = fetchCalls.length;
        if (call === 1) {
            await new Promise((resolve) => { resolveInitialList = resolve; });
        }
        return successfulResponse({ call });
    };

    const page = '/settings?paginate=true&page=1&limit=10';
    const pendingList = apiRequest(page);
    await Promise.resolve();
    await apiRequest('/settings/123', { method: 'PUT', body: '{}' });
    resolveInitialList();
    const refreshedList = await pendingList;
    const revisited = await apiRequest(page);

    assert.equal(fetchCalls.length, 3);
    assert.equal(refreshedList.call, 3);
    assert.equal(revisited.call, 3);
});
