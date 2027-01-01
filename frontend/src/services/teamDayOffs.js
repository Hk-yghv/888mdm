import { apiRequest } from './apiClient';

async function request(path, options = {}) {
    return apiRequest(`/team-dayoffs${path}`, { ...options, subBrandContext: false });
}

export async function listTeamDayOffs(options = {}) {
    const params = new URLSearchParams();
    if (options.page !== undefined && options.limit !== undefined) {
        params.set('paginate', 'true');
        params.set('page', String(options.page));
        params.set('limit', String(options.limit));
        if (options.search) params.set('search', options.search);
    }
    const query = params.toString();
    const payload = await request(query ? `?${query}` : '');
    if (!Array.isArray(payload.dayOffs)) throw new Error('The server returned an invalid Day Off list');
    if (options.page !== undefined && options.limit !== undefined) {
        if (!Number.isSafeInteger(payload.totalCount) || payload.totalCount < 0) {
            throw new Error('The server returned an invalid paginated Day Off list');
        }
        return { dayOffs: payload.dayOffs, totalCount: payload.totalCount };
    }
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
