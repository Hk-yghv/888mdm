import { apiRequest } from './apiClient';

async function request(path, options = {}) {
    return apiRequest(path, options);
}

export async function listBrands(options = {}) {
    const settings = typeof options === 'boolean' ? { includeAccountCounts: options } : options;
    const params = new URLSearchParams();
    if (settings.includeAccountCounts) params.set('includeAccountCounts', 'true');
    if (settings.includeAllBrands) params.set('includeAllBrands', 'true');
    if (settings.order) params.set('order', settings.order);
    if (settings.includeSubBrandCounts) params.set('includeSubBrandCounts', 'true');
    if (settings.page !== undefined && settings.limit !== undefined) {
        params.set('paginate', 'true');
        params.set('page', String(settings.page));
        params.set('limit', String(settings.limit));
        if (settings.search) params.set('search', settings.search);
    }
    const suffix = params.toString() ? `?${params}` : '';
    const payload = await request(`/brands${suffix}`);
    if (!Array.isArray(payload.brands)) throw new Error('The server returned an invalid Brand list');
    if (settings.includeAccountCounts && payload.brands.some((brand) => (
        !Number.isSafeInteger(brand.accountCount) || brand.accountCount < 0
    ))) {
        throw new Error('The server returned invalid Brand account counts');
    }
    if (settings.page !== undefined && settings.limit !== undefined) {
        if (!Number.isSafeInteger(payload.totalCount) || payload.totalCount < 0) {
            throw new Error('The server returned an invalid paginated Brand list');
        }
        return { brands: payload.brands, totalCount: payload.totalCount };
    }
    return payload.brands;
}

export async function getBrand(id) {
    const payload = await request(`/brands/${encodeURIComponent(id)}`);
    return payload.brand;
}

export async function createBrand(values) {
    const payload = await request('/brands', { method: 'POST', body: JSON.stringify(values) });
    return payload.brand;
}

export async function updateBrand(id, values) {
    const payload = await request(`/brands/${encodeURIComponent(id)}`, {
        method: 'PUT',
        body: JSON.stringify(values),
    });
    return payload.brand;
}

export async function deleteBrand(id) {
    return request(`/brands/${encodeURIComponent(id)}`, { method: 'DELETE' });
}

export async function listSubBrands(brandId = '', includeUnassigned = false, options = {}) {
    const settings = typeof options === 'boolean' ? { includeAccountCounts: options } : options;
    const params = new URLSearchParams();
    if (brandId) params.set('brandId', brandId);
    if (includeUnassigned) params.set('includeUnassigned', 'true');
    if (settings.includeAccountCounts) params.set('includeAccountCounts', 'true');
    if (settings.includeAllBrands) params.set('includeAllBrands', 'true');
    if (settings.order) params.set('order', settings.order);
    if (settings.page !== undefined && settings.limit !== undefined) {
        params.set('paginate', 'true');
        params.set('page', String(settings.page));
        params.set('limit', String(settings.limit));
        if (settings.search) params.set('search', settings.search);
    }
    const suffix = params.toString() ? `?${params}` : '';
    const payload = await request(`/subbrands${suffix}`);
    if (!Array.isArray(payload.subBrands)) throw new Error('The server returned an invalid Subbrand list');
    if (settings.includeAccountCounts && payload.subBrands.some((subBrand) => (
        !Number.isSafeInteger(subBrand.accountCount) || subBrand.accountCount < 0
    ))) {
        throw new Error('The server returned invalid Subbrand account counts');
    }
    if (settings.page !== undefined && settings.limit !== undefined) {
        if (!Number.isSafeInteger(payload.totalCount) || payload.totalCount < 0) {
            throw new Error('The server returned an invalid paginated Subbrand list');
        }
        return { subBrands: payload.subBrands, totalCount: payload.totalCount };
    }
    return payload.subBrands;
}

export async function getSubBrand(id) {
    const payload = await request(`/subbrands/${encodeURIComponent(id)}`);
    return payload.subBrand;
}

export async function createSubBrand(values) {
    const payload = await request('/subbrands', { method: 'POST', body: JSON.stringify(values) });
    return payload.subBrand;
}

export async function updateSubBrand(id, values) {
    const payload = await request(`/subbrands/${encodeURIComponent(id)}`, {
        method: 'PUT',
        body: JSON.stringify(values),
    });
    return payload.subBrand;
}

export async function deleteSubBrand(id) {
    return request(`/subbrands/${encodeURIComponent(id)}`, { method: 'DELETE' });
}
