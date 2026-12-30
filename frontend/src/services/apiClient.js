import { getCurrentBrandId, getCurrentSubBrandId } from '../utils/currentBrand';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';
const STAFF_API_PATH = '/api/partner-staff';

function getPartnerStaffPage(pathname) {
    if (/^\/dashboard\/[^/]+\/detail\/?$/.test(pathname)) return '/dashboard';
    if (/^\/data_management\/event_management(?:\/[^/]+\/detail)?\/?$/.test(pathname)) {
        return '/data_management/event_management';
    }
    return pathname;
}

export async function apiRequest(path, options = {}) {
    const { tenantContext = true, subBrandContext = tenantContext, ...requestOptions } = options;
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
    if (response.status === 401
        && !['/auth/login', '/auth/verify-two-factor', '/auth/logout'].includes(path)
        && typeof window !== 'undefined') {
        window.dispatchEvent(new Event('account-session-expired'));
    }
    if (!response.ok) {
        const error = new Error(payload.message || `Request failed (${response.status})`);
        error.status = response.status;
        error.retryAfterSeconds = Number(response.headers.get('Retry-After')) || 0;
        throw error;
    }
    return payload;
}
