import { getCurrentBrandId, getCurrentSubBrandId } from '../utils/currentBrand.js';

const API_URL = import.meta.env?.VITE_API_URL || 'http://localhost:5000/api';
const STAFF_API_PATH = '/api/partner-staff';
const MAX_PAGINATED_CACHE_ENTRIES = 40;
const PAGINATED_CACHE_CHANNEL_NAME = 'mdm-paginated-api-cache';
const paginatedResponseCache = new Map();
let paginatedCacheVersion = 0;
let paginatedCacheChannel;

function getPartnerStaffPage(pathname) {
    if (/^\/dashboard\/[^/]+\/detail\/?$/.test(pathname)) return '/dashboard';
    if (/^\/data_management\/event_management(?:\/[^/]+\/detail)?\/?$/.test(pathname)) {
        return '/data_management/event_management';
    }
    return pathname;
}

export async function apiRequest(path, options = {}) {
    const {
        tenantContext = true,
        subBrandContext = tenantContext,
        cacheMode = 'default',
        ...requestOptions
    } = options;
    const headers = {
        'Content-Type': 'application/json',
        ...requestOptions.headers,
    };
    const subBrandId = subBrandContext ? getCurrentSubBrandId() : '';
    const brandId = tenantContext ? getCurrentBrandId() : '';
    if (brandId) headers['X-Brand-ID'] = brandId;
    if (subBrandId) headers['X-Subbrand-ID'] = subBrandId;
    if (API_URL.includes('/api/partner-staff') && typeof window !== 'undefined') {
        headers['X-Partner-Staff-Page'] = getPartnerStaffPage(window.location.pathname);
    }

    const requestConfig = {
        ...requestOptions,
        credentials: 'include',
        headers,
    };
    const method = String(requestConfig.method || 'GET').toUpperCase();
    const query = new URLSearchParams(path.split('?')[1] || '');
    const isPaginatedRead = method === 'GET' && query.get('paginate') === 'true';
    const hasNoCacheHeader = /no-cache|no-store/i.test(headers['Cache-Control'] || '');
    const bypassCache = cacheMode === 'reload';
    const useCache = isPaginatedRead && (!hasNoCacheHeader || bypassCache);
    const brandContext = tenantContext ? brandId : '';
    const subBrand = subBrandContext ? subBrandId : '';
    const normalizedQuery = new URLSearchParams(path.split('?')[1] || '');
    normalizedQuery.sort();
    const staffPage = API_URL.includes(STAFF_API_PATH) && typeof window !== 'undefined'
        ? getPartnerStaffPage(window.location.pathname)
        : '';
    const cacheKey = JSON.stringify([
        API_URL,
        path.split('?')[0],
        normalizedQuery.toString(),
        brandContext,
        subBrand,
        staffPage,
    ]);

    if (useCache) ensurePaginatedCacheChannel();

    if (useCache && !bypassCache) {
        const cached = getPaginatedCacheEntry(cacheKey);
        if (cached) {
            return cached.promise
                ? cached.promise.then(cloneResponse)
                : cloneResponse(cached.payload);
        }
    }

    let responseVersion = paginatedCacheVersion;
    const cacheEntry = { promise: null, payload: null };
    const requestPromise = fetchApiPayload(path, requestConfig);
    const shouldCachePendingRequest = useCache && !bypassCache;
    if (shouldCachePendingRequest) {
        cacheEntry.promise = requestPromise;
        setPaginatedCacheEntry(cacheKey, cacheEntry);
    }

    try {
        let payload = await requestPromise;
        let refreshAttempts = 0;
        while (useCache && responseVersion !== paginatedCacheVersion && refreshAttempts < 2) {
            responseVersion = paginatedCacheVersion;
            payload = await fetchApiPayload(path, requestConfig);
            refreshAttempts += 1;
        }
        if (method !== 'GET') clearPaginatedRequestCache();
        const canReplaceEntry = bypassCache
            || paginatedResponseCache.get(cacheKey) === cacheEntry
            || !paginatedResponseCache.has(cacheKey);
        if (useCache && responseVersion === paginatedCacheVersion && canReplaceEntry) {
            setPaginatedCacheEntry(cacheKey, { promise: null, payload: cloneResponse(payload) });
        }
        return payload;
    } catch (requestError) {
        if (shouldCachePendingRequest && paginatedResponseCache.get(cacheKey) === cacheEntry) {
            paginatedResponseCache.delete(cacheKey);
        }
        throw requestError;
    }
}

export function clearPaginatedRequestCache(notifyOtherTabs = true) {
    paginatedCacheVersion += 1;
    paginatedResponseCache.clear();
    if (notifyOtherTabs) paginatedCacheChannel?.postMessage('invalidate');
}

function ensurePaginatedCacheChannel() {
    if (paginatedCacheChannel || typeof window === 'undefined' || typeof BroadcastChannel === 'undefined') {
        return;
    }
    paginatedCacheChannel = new BroadcastChannel(PAGINATED_CACHE_CHANNEL_NAME);
    paginatedCacheChannel.addEventListener('message', (event) => {
        if (event.data === 'invalidate') clearPaginatedRequestCache(false);
    });
}

function getPaginatedCacheEntry(key) {
    const entry = paginatedResponseCache.get(key);
    if (!entry) return null;
    paginatedResponseCache.delete(key);
    paginatedResponseCache.set(key, entry);
    return entry;
}

function setPaginatedCacheEntry(key, entry) {
    paginatedResponseCache.delete(key);
    paginatedResponseCache.set(key, entry);
    while (paginatedResponseCache.size > MAX_PAGINATED_CACHE_ENTRIES) {
        paginatedResponseCache.delete(paginatedResponseCache.keys().next().value);
    }
}

function cloneResponse(payload) {
    return JSON.parse(JSON.stringify(payload));
}

export async function apiRequestBlob(path, options = {}) {
    const headers = {};
    const tenantContext = options.tenantContext !== false;
    const subBrandContext = options.subBrandContext !== false;
    if (tenantContext) {
        const brandId = getCurrentBrandId();
        if (brandId) headers['X-Brand-ID'] = brandId;
    }
    if (subBrandContext) {
        const subBrandId = getCurrentSubBrandId();
        if (subBrandId) headers['X-Subbrand-ID'] = subBrandId;
    }

    const requestConfig = {
        method: 'GET',
        credentials: 'include',
        headers,
    };
    let response;
    try {
        response = await fetch(`${API_URL}${path}`, requestConfig);
    } catch (requestError) {
        if (
            requestError?.name === 'AbortError'
            || !API_URL.includes(STAFF_API_PATH)
            || API_URL.startsWith('/')
            || typeof window === 'undefined'
        ) {
            throw requestError;
        }
        response = await fetch(`${STAFF_API_PATH}${path}`, requestConfig);
    }
    if (response.status === 401) {
        clearPaginatedRequestCache();
        if (!['/auth/login', '/auth/verify-two-factor', '/auth/logout'].includes(path)) {
            window.dispatchEvent(new Event('account-session-expired'));
        }
    }
    if (!response.ok) {
        const payload = await response.json().catch(() => ({}));
        throw new Error(payload.message || `Request failed (${response.status})`);
    }
    return response.blob();
}

async function fetchApiPayload(path, requestConfig) {
    let response;
    try {
        response = await fetch(`${API_URL}${path}`, requestConfig);
    } catch (requestError) {
        if (requestError?.name === 'AbortError'
            || !API_URL.includes(STAFF_API_PATH)
            || API_URL.startsWith('/')
            || typeof window === 'undefined') {
            throw requestError;
        }
        response = await fetch(`${STAFF_API_PATH}${path}`, requestConfig);
    }
    const payload = await response.json().catch(() => ({}));
    if (response.status === 401) {
        clearPaginatedRequestCache();
        if (!['/auth/login', '/auth/verify-two-factor', '/auth/logout'].includes(path)
            && typeof window !== 'undefined') {
            window.dispatchEvent(new Event('account-session-expired'));
        }
    }
    if (!response.ok) {
        const error = new Error(payload.message || `Request failed (${response.status})`);
        error.status = response.status;
        error.retryAfterSeconds = Number(response.headers.get('Retry-After')) || 0;
        throw error;
    }
    return payload;
}
