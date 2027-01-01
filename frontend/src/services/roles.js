import { apiRequest } from './apiClient';

async function request(path, options = {}) {
    return apiRequest(path, options);
}

export async function listRoles(options = {}) {
    const settings = typeof options === 'boolean' ? { includeAccountCounts: options } : options;
    const params = new URLSearchParams();
    if (settings.includeAccountCounts) params.set('includeAccountCounts', 'true');
    if (settings.includeAllBrands) params.set('includeAllBrands', 'true');
    if (settings.order) params.set('order', settings.order);
    const suffix = params.toString() ? `?${params}` : '';
    const payload = await request(`/roles${suffix}`);
    if (!Array.isArray(payload.roles)) throw new Error('The server returned an invalid Role list');
    if (settings.includeAccountCounts && payload.roles.some((role) => (
        !Number.isSafeInteger(role.accountCount) || role.accountCount < 0
    ))) {
        throw new Error('The server returned invalid Role account counts');
    }
    return payload.roles;
}

export async function createRole(values) {
    const payload = await request('/roles', { method: 'POST', body: JSON.stringify(values) });
    return payload.role;
}

export async function getRole(id) {
    const payload = await request(`/roles/${encodeURIComponent(id)}`);
    return payload.role;
}

export async function updateRole(id, values) {
    const payload = await request(`/roles/${encodeURIComponent(id)}`, {
        method: 'PUT',
        body: JSON.stringify(values),
    });
    return payload.role;
}

export async function updateRolePermissions(id, defaultPermissions) {
    const payload = await request(`/roles/${encodeURIComponent(id)}/permissions`, {
        method: 'PUT',
        body: JSON.stringify({ defaultPermissions }),
    });
    if (!payload.role || typeof payload.role !== 'object') {
        throw new Error('The server returned an invalid Role permissions response');
    }
    return payload.role;
}

export async function deleteRole(id) {
    return request(`/roles/${encodeURIComponent(id)}`, { method: 'DELETE' });
}
