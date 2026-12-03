import { apiRequest } from './apiClient';

async function request(path, options = {}) {
    return apiRequest(`/team-members${path}`, { ...options, subBrandContext: false });
}

export async function listTeamMembers() {
    const payload = await request('');
    if (!Array.isArray(payload.members)) throw new Error('The server returned an invalid Team Member list');
    return payload.members;
}

export async function createTeamMember(values) {
    const payload = await request('', { method: 'POST', body: JSON.stringify(values) });
    return payload.member;
}

export async function updateTeamMember(id, values) {
    const payload = await request(`/${encodeURIComponent(id)}`, {
        method: 'PUT',
        body: JSON.stringify(values),
    });
    return payload.member;
}

export async function deleteTeamMember(id) {
    return request(`/${encodeURIComponent(id)}`, { method: 'DELETE' });
}
