import { listNames } from './names';
import { updateConfiguredNameDisplays } from '../utils/nameDisplay';
import { apiRequest } from './apiClient';

async function request(path, options = {}) {
    return apiRequest(`/lost-modes${path}`, options);
}

export async function listLostModeSettings(includeAllBrands = false, options = {}) {
    const params = new URLSearchParams();
    if (includeAllBrands) params.set('includeAllBrands', 'true');
    if (options.order) params.set('order', options.order);
    addPaginationParams(params, options);
    const suffix = params.toString() ? `?${params}` : '';
    const payload = await request(`/settings${suffix}`);
    if (!Array.isArray(payload.settings)) throw new Error('The server returned an invalid Lost Mode settings list');
    if (options.page !== undefined && options.limit !== undefined) {
        return validatePage(payload, 'Lost Mode settings');
    }
    return payload.settings;
}

export async function createLostModeSetting(values) {
    const payload = await request('/settings', { method: 'POST', body: JSON.stringify(values) });
    return payload.setting;
}

export async function updateLostModeSetting(id, values) {
    const payload = await request(`/settings/${encodeURIComponent(id)}`, {
        method: 'PUT',
        body: JSON.stringify(values),
    });
    return payload.setting;
}

export async function deleteLostModeSetting(id) {
    return request(`/settings/${encodeURIComponent(id)}`, { method: 'DELETE' });
}

export async function listTelegramBots(includeAllBrands = false, options = {}) {
      const params = new URLSearchParams();
      if (includeAllBrands) params.set('includeAllBrands', 'true');
      if (options.order) params.set('order', options.order);
      addPaginationParams(params, options);
      const suffix = params.toString() ? `?${params}` : '';
      const payload = await request(`/bots${suffix}`);
      if (!Array.isArray(payload.bots)) throw new Error('The server returned an invalid Telegram Bot list');
      if (options.page !== undefined && options.limit !== undefined) {
          return validatePage(payload, 'Telegram Bot');
      }
      return payload.bots;
}

export async function createTelegramBot(values) {
      const payload = await request('/bots', { method: 'POST', body: JSON.stringify(values) });
      return payload.bot;
}

export async function updateTelegramBot(id, values) {
      const payload = await request(`/bots/${encodeURIComponent(id)}`, {
          method: 'PUT',
          body: JSON.stringify(values),
      });
      return payload.bot;
}

export async function deleteTelegramBot(id) {
      return request(`/bots/${encodeURIComponent(id)}`, { method: 'DELETE' });
}

export async function listLostModeBotSettings(includeAllBrands = false, options = {}) {
    const params = new URLSearchParams();
    if (includeAllBrands) params.set('includeAllBrands', 'true');
    if (options.order) params.set('order', options.order);
    addPaginationParams(params, options);
    const suffix = params.toString() ? `?${params}` : '';
    const payload = await request(`/bot-settings${suffix}`);
    if (!Array.isArray(payload.settings)) throw new Error('The server returned an invalid Bot Send settings list');
    if (options.page !== undefined && options.limit !== undefined) {
        return validatePage(payload, 'Bot Send settings');
    }
    return payload.settings;
}

function addPaginationParams(params, options) {
    if (options.page === undefined || options.limit === undefined) return;
    params.set('paginate', 'true');
    params.set('page', String(options.page));
    params.set('limit', String(options.limit));
    if (options.search) params.set('search', options.search);
}

function validatePage(payload, label) {
    if (!Number.isSafeInteger(payload.totalCount) || payload.totalCount < 0) {
        throw new Error(`The server returned an invalid paginated ${label} list`);
    }
    if (!Number.isSafeInteger(payload.maxOrderNum) || payload.maxOrderNum < 0) {
        throw new Error(`The server returned an invalid paginated ${label} order number`);
    }
    return {
        items: payload.settings || payload.bots,
        totalCount: payload.totalCount,
        maxOrderNum: payload.maxOrderNum,
    };
}

export async function createLostModeBotSetting(values) {
    const payload = await request('/bot-settings', { method: 'POST', body: JSON.stringify(values) });
    return payload.setting;
}

export async function updateLostModeBotSetting(id, values) {
    const payload = await request(`/bot-settings/${encodeURIComponent(id)}`, {
        method: 'PUT',
        body: JSON.stringify(values),
    });
    return payload.setting;
}

export async function setLostModeBotSettingActive(id, isActive) {
    const payload = await request(`/bot-settings/${encodeURIComponent(id)}/active`, {
        method: 'PATCH',
        body: JSON.stringify({ isActive }),
    });
    return payload.setting;
}

export async function deleteLostModeBotSetting(id) {
    return request(`/bot-settings/${encodeURIComponent(id)}`, { method: 'DELETE' });
}

export async function listLostModeDevices(options = {}) {
    const params = new URLSearchParams();
    if (options.page) {
        params.set('paginate', 'true');
        params.set('tab', 'action');
        params.set('page', options.page);
        params.set('limit', options.limit);
        params.set('search', options.search || '');
    }
    const suffix = params.toString() ? `?${params}` : '';
    const [payload, names] = await Promise.all([request(`/devices${suffix}`), listNames()]);
    if (!Array.isArray(payload.contracts)) throw new Error('The server returned an invalid device list');
    return {
        ...payload,
        contracts: updateConfiguredNameDisplays(payload.contracts, names),
    };
}

export async function activateLostMode(id, values) {
    return request(`/devices/${encodeURIComponent(id)}/lost`, {
        method: 'POST',
        body: JSON.stringify(values),
    });
}

export async function confirmLostMode(id, values) {
    return request(`/devices/${encodeURIComponent(id)}/lost/confirm`, {
        method: 'POST',
        body: JSON.stringify(values),
    });
}

export async function rejectLostMode(id, values) {
    return request(`/devices/${encodeURIComponent(id)}/lost/reject`, {
        method: 'POST',
        body: JSON.stringify(values),
    });
}

export async function deactivateLostMode(id, values) {
    return request(`/devices/${encodeURIComponent(id)}/unlost`, {
        method: 'POST',
        body: JSON.stringify(values),
    });
}

export async function updateLostModeHistory(contractId, kind, index, values) {
    return request(`/devices/${encodeURIComponent(contractId)}/history/${encodeURIComponent(kind)}/${index}`, {
        method: 'PATCH',
        body: JSON.stringify(values),
    });
}

export async function deleteLostModeHistory(contractId, kind, index) {
    return request(`/devices/${encodeURIComponent(contractId)}/history/${encodeURIComponent(kind)}/${index}`, {
        method: 'DELETE',
    });
}
