import { apiRequest } from './apiClient';

async function request(path, options = {}) {
    return apiRequest(`/accounts${path}`, options);
}

export function loginAccount(username, password, rememberDevice = false) {
    return apiRequest('/auth/login', {
        method: 'POST',
        tenantContext: false,
        body: JSON.stringify({ username, password, rememberDevice }),
    });
}

export function verifyAccountTwoFactor(challengeToken, code, rememberDevice = false) {
    return apiRequest('/auth/verify-two-factor', {
        method: 'POST',
        tenantContext: false,
        body: JSON.stringify({ challengeToken, code, rememberDevice }),
    });
}

export function getCurrentSession() {
    return apiRequest('/auth/session', { tenantContext: false });
}

export async function getSessionCommand() {
    const payload = await apiRequest('/auth/session/command', { tenantContext: false });
    if (payload.command !== null && payload.command !== 'reload') {
        throw new Error('The server returned an invalid Account session command');
    }
    return payload.command;
}

export function logoutAccount() {
    return apiRequest('/auth/logout', { method: 'POST', tenantContext: false });
}

export async function getMyAccountProfile() {
    const payload = await request('/profile');
    if (!payload.account?._id) throw new Error('The server returned an invalid Account Profile');
    return payload.account;
}

export async function updateMyAccountProfile(values) {
    const payload = await request('/profile', {
        method: 'PUT',
        body: JSON.stringify(values),
    });
    if (!payload.account?._id) throw new Error('The server returned an invalid Account Profile');
    return payload.account;
}

export async function updateMyAccountProfilePhoto(profileImage) {
    const payload = await request('/profile/photo', {
        method: 'PATCH',
        body: JSON.stringify({ profileImage }),
    });
    if (!payload.account?._id) throw new Error('The server returned an invalid Account Profile');
    return payload.account;
}

export async function listAccounts(options = {}) {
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
    const isPaginated = options.page !== undefined && options.limit !== undefined;
    const payload = await request(suffix, isPaginated
        ? options.forceRefresh
            ? { cacheMode: 'reload', headers: { 'Cache-Control': 'no-cache' } }
            : {}
        : { headers: { 'Cache-Control': 'no-cache' } });
    if (!Array.isArray(payload.accounts)) throw new Error('The server returned an invalid Account list');
    if (options.page !== undefined && options.limit !== undefined) {
        if (!Number.isSafeInteger(payload.totalCount) || payload.totalCount < 0) {
            throw new Error('The server returned an invalid paginated Account list');
        }
        return { accounts: payload.accounts, totalCount: payload.totalCount };
    }
    return payload.accounts; // each account includes contractStats, isOnline, onlineDeviceCount, activeOtp
}

export async function createAccount(values) {
    const payload = await request('', { method: 'POST', body: JSON.stringify(values) });
    return payload.account;
}

export async function updateAccount(id, values) {
    const payload = await request(`/${encodeURIComponent(id)}`, {
        method: 'PUT',
        body: JSON.stringify(values),
    });
    return payload.account;
}

export async function setAccountActive(id, isActive) {
    const payload = await request(`/${encodeURIComponent(id)}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ isActive }),
    });
    return payload.account;
}

export async function getAccountPermissions(id) {
    const payload = await request(`/${encodeURIComponent(id)}/permissions`);
    return {
        permissions: payload.permissions || {},
        defaultPage: payload.defaultPage || '',
    };
}

export async function updateAccountPermissions(id, permissions, defaultPage = '') {
    const payload = await request(`/${encodeURIComponent(id)}/permissions`, {
        method: 'PUT',
        body: JSON.stringify({ permissions, defaultPage }),
    });
    return {
        permissions: payload.permissions || {},
        defaultPage: payload.defaultPage || '',
    };
}

export async function listAccountHistory(id) {
    const payload = await request(`/${encodeURIComponent(id)}/history`);
    if (!Array.isArray(payload.history)) throw new Error('The server returned an invalid Account history');
    return payload.history;
}

export async function listAccountDeviceSessions(id) {
    const payload = await request(`/${encodeURIComponent(id)}/sessions`, {
        headers: { 'Cache-Control': 'no-cache' },
    });
    if (!Array.isArray(payload.devices)) {
        throw new Error('The server returned an invalid Account device list');
    }
    return payload.devices;
}

export async function sendAccountSessionCommand(id, sessionId, action) {
    if (!['logout', 'reload'].includes(action)) {
        throw new Error('Select a valid Account device action');
    }
    const payload = await request(
        `/${encodeURIComponent(id)}/sessions/${encodeURIComponent(sessionId)}/command`,
        {
            method: 'POST',
            body: JSON.stringify({ action }),
        },
    );
    if (!payload.success || payload.action !== action) {
        throw new Error('The server did not confirm the Account device action');
    }
    return payload;
}

export async function deleteAccount(id) {
    return request(`/${encodeURIComponent(id)}`, { method: 'DELETE' });
}
