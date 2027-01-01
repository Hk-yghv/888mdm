import { apiRequest } from './apiClient';

async function request(path, options = {}) {
    return apiRequest(path, options);
}

export async function listNames(options = {}) {
    const params = new URLSearchParams();
    if (options.includeAllBrands) params.set('includeAllBrands', 'true');
    if (options.order) params.set('order', options.order);
    if (options.page !== undefined && options.limit !== undefined) {
        params.set('paginate', 'true');
        params.set('page', String(options.page));
        params.set('limit', String(options.limit));
        if (options.search) params.set('search', options.search);
    }
    const suffix = params.toString() ? `?${params}` : '';
    const payload = await request(`/names${suffix}`);
    if (!Array.isArray(payload.names)) throw new Error('The server returned an invalid Name list');
    if (options.page !== undefined && options.limit !== undefined) {
        if (!Number.isSafeInteger(payload.totalCount) || payload.totalCount < 0
            || !Number.isFinite(payload.maxOrderNum)) {
            throw new Error('The server returned an invalid paginated Name list');
        }
        return { names: payload.names, totalCount: payload.totalCount, maxOrderNum: payload.maxOrderNum };
    }
    return payload.names;
}

export async function createName(values) {
    const payload = await request('/names', { method: 'POST', body: JSON.stringify(values) });
    return payload.name;
}

export async function getName(id) {
    const payload = await request(`/names/${encodeURIComponent(id)}`);
    return payload.name;
}

export async function updateName(id, values) {
    const payload = await request(`/names/${encodeURIComponent(id)}`, { method: 'PUT', body: JSON.stringify(values) });
    return payload.name;
}

export async function deleteName(id) {
    return request(`/names/${encodeURIComponent(id)}`, { method: 'DELETE' });
}
