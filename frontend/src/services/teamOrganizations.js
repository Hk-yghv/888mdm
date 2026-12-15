import { apiRequest } from './apiClient';

async function request(path, options = {}) {
    return apiRequest(`/team-organizations${path}`, { ...options, subBrandContext: false });
}

export async function listTeamOrganizations() {
    const payload = await request('');
    if (!Array.isArray(payload.organizations)) {
        throw new Error('The server returned an invalid Organizational Chart list');
    }
    return payload.organizations;
}

export async function createTeamOrganization(values) {
    const payload = await request('', { method: 'POST', body: JSON.stringify(values) });
    return payload.organization;
}

export async function updateTeamOrganization(id, values) {
    const payload = await request(`/${encodeURIComponent(id)}`, {
        method: 'PUT',
        body: JSON.stringify(values),
    });
    return payload.organization;
}

export async function deleteTeamOrganization(id) {
    return request(`/${encodeURIComponent(id)}`, { method: 'DELETE' });
}
