import { apiRequest } from './apiClient';

async function request(path, options = {}) {
    return apiRequest(path, options);
}

export async function listProductSettings(type = '', options = {}) {
    const params = new URLSearchParams();
    if (type) params.set('type', type);
    if (options.includeAllBrandsType) params.set('includeAllBrandsType', options.includeAllBrandsType);
    if (options.modelId) params.set('modelId', options.modelId);
    if (options.order) params.set('order', options.order);
    const suffix = params.toString() ? `?${params}` : '';
    const requestOptions = options.brandId
        ? { headers: { 'X-Brand-ID': options.brandId }, subBrandContext: false }
        : {};
    const payload = await request(`/product-settings${suffix}`, requestOptions);
    if (!Array.isArray(payload.settings)) throw new Error('The server returned an invalid product settings list');
    return payload.settings;
}

export async function getProductSetting(id) {
    const payload = await request(`/product-settings/${encodeURIComponent(id)}`);
    return payload.setting;
}

export async function createProductSetting(values) {
    const payload = await request('/product-settings', { method: 'POST', body: JSON.stringify(values) });
    return payload.setting;
}

export async function updateProductSetting(id, values) {
    const payload = await request(`/product-settings/${encodeURIComponent(id)}`, {
        method: 'PUT',
        body: JSON.stringify(values),
    });
    return payload.setting;
}

export async function deleteProductSetting(id) {
    return request(`/product-settings/${encodeURIComponent(id)}`, { method: 'DELETE' });
}
