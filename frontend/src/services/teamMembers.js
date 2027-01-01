import { apiRequest } from './apiClient';

async function request(path, options = {}) {
    return apiRequest(`/team-members${path}`, { ...options, subBrandContext: false });
}

export async function listTeamMembers(options = {}) {
    const params = new URLSearchParams();
    if (options.page !== undefined && options.limit !== undefined) {
        params.set('paginate', 'true');
        params.set('page', String(options.page));
        params.set('limit', String(options.limit));
        if (options.search) params.set('search', options.search);
    }
    const query = params.toString();
    const payload = await request(query ? `?${query}` : '');
    if (!Array.isArray(payload.members)) throw new Error('The server returned an invalid Team Member list');
    if (options.page !== undefined && options.limit !== undefined) {
        if (!Number.isSafeInteger(payload.totalCount) || payload.totalCount < 0) {
            throw new Error('The server returned an invalid paginated Team Member list');
        }
        return { members: payload.members, totalCount: payload.totalCount };
    }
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
