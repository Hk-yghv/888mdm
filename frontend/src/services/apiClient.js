const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';

export async function apiRequest(path, options = {}) {
    const { tenantContext = true, subBrandContext = tenantContext, ...requestOptions } = options;
    const headers = {
        'Content-Type': 'application/json',
        ...requestOptions.headers,
    };
    const subBrandId = subBrandContext && typeof window !== 'undefined'
        ? window.localStorage.getItem('activeSubBrandId')
        : '';
    const brandId = tenantContext && typeof window !== 'undefined'
        ? window.localStorage.getItem('activeBrandId')
        : '';
    if (brandId) headers['X-Brand-ID'] = brandId;
    if (subBrandId) headers['X-Subbrand-ID'] = subBrandId;

    const response = await fetch(`${API_URL}${path}`, {
        ...requestOptions,
        credentials: 'include',
        headers,
    });
    const payload = await response.json().catch(() => ({}));
    if (response.status === 401 && !path.startsWith('/auth/') && typeof window !== 'undefined') {
        window.dispatchEvent(new Event('account-session-expired'));
    }
    if (!response.ok) {
        const error = new Error(payload.message || `Request failed (${response.status})`);
        error.status = response.status;
        throw error;
    }
    return payload;
}
