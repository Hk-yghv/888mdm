import { apiRequest } from './apiClient';

async function request(path, options = {}) {
    return apiRequest(`/team-dayoffs${path}`, { ...options, subBrandContext: false });
}

export async function listTeamDayOffs() {
    const payload = await request('');
    if (!Array.isArray(payload.dayOffs)) throw new Error('The server returned an invalid Day Off list');
    return payload.dayOffs;
}

export async function createTeamDayOff(values) {
    const payload = await request('', { method: 'POST', body: JSON.stringify(values) });
    return payload.dayOff;
}

export async function updateTeamDayOff(id, values) {
    const payload = await request(`/${encodeURIComponent(id)}`, {
        method: 'PUT',
        body: JSON.stringify(values),
    });
    return payload.dayOff;
}

export async function deleteTeamDayOff(id) {
    return request(`/${encodeURIComponent(id)}`, { method: 'DELETE' });
}
