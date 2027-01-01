import { apiRequest } from './apiClient';

const request = (path, options = {}) => apiRequest(path, options);

export async function listMailConfigs(type = '', options = {}) {
    const params = new URLSearchParams();
    if (type) params.set('type', type);
    if (options.order) params.set('order', options.order);
    if (options.page !== undefined && options.limit !== undefined) {
        params.set('paginate', 'true');
        params.set('page', String(options.page));
        params.set('limit', String(options.limit));
        if (options.search) params.set('search', options.search);
    }
    const query = params.toString();
    const payload = await request(`/mail-configs${query ? `?${query}` : ''}`);
    if (!Array.isArray(payload.configs)) {
        throw new Error('The server returned an invalid Mail Config list');
    }
    if (options.page !== undefined && options.limit !== undefined) {
        if (!Number.isSafeInteger(payload.totalCount) || payload.totalCount < 0) {
            throw new Error('The server returned an invalid paginated Mail Config list');
        }
        if (!Number.isSafeInteger(payload.maxOrderNum) || payload.maxOrderNum < 0) {
            throw new Error('The server returned an invalid paginated Mail Config order number');
        }
        return {
            configs: payload.configs,
            totalCount: payload.totalCount,
            maxOrderNum: payload.maxOrderNum,
        };
    }
    return payload.configs;
}

export async function getMailConfig(id) {
    if (!id) throw new Error('A Mail Config is required');
    const payload = await request(`/mail-configs/${encodeURIComponent(id)}`);
    if (!payload.config || typeof payload.config !== 'object') {
        throw new Error('The server did not return this Mail Config');
    }
    return payload.config;
}

export async function getMailConfigSecrets(id) {
    if (!id) throw new Error('A Mail Config is required');
    const payload = await request(`/mail-configs/${encodeURIComponent(id)}/secrets`);
    if (!payload.secrets || typeof payload.secrets !== 'object') {
        throw new Error('The server did not return this Mail Config secrets');
    }
    return payload.secrets;
}

export async function createMailConfig(details) {
    const payload = await request('/mail-configs', {
        method: 'POST',
        body: JSON.stringify(details),
    });
    if (!payload.config || typeof payload.config !== 'object') {
        throw new Error('The server did not return the created Mail Config');
    }
    return payload.config;
}

export async function updateMailConfig(id, details) {
    if (!id) throw new Error('A Mail Config is required');
    const payload = await request(`/mail-configs/${encodeURIComponent(id)}`, {
        method: 'PUT',
        body: JSON.stringify(details),
    });
    if (!payload.config || typeof payload.config !== 'object') {
        throw new Error('The server did not return the updated Mail Config');
    }
    return payload.config;
}

export async function deleteMailConfig(id) {
    if (!id) throw new Error('A Mail Config is required');
    return request(`/mail-configs/${encodeURIComponent(id)}`, { method: 'DELETE' });
}

export async function getMailConfigDeviceHistory(id) {
    if (!id) throw new Error('A Mail Config is required');
    const payload = await request(`/mail-configs/${encodeURIComponent(id)}/history`);
    if (!Array.isArray(payload.devices)) {
        throw new Error('The server returned an invalid Mail Config device history');
    }
    return payload.devices;
}

export async function getMailConfigEditHistory(id) {
    if (!id) throw new Error('A Mail Config is required');
    const payload = await request(`/mail-configs/${encodeURIComponent(id)}/edit-history`);
    if (!Array.isArray(payload.history)) {
        throw new Error('The server returned an invalid Mail Config edit history');
    }
    return payload.history;
}
