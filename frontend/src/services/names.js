import { apiRequest } from './apiClient';

async function request(path, options = {}) {
    return apiRequest(path, options);
}

export async function listNames(options = {}) {
    const suffix = options.includeAllBrands ? '?includeAllBrands=true' : '';
    const payload = await request(`/names${suffix}`);
    if (!Array.isArray(payload.names)) throw new Error('The server returned an invalid Name list');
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
