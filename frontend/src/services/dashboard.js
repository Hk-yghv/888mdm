import { apiRequest } from './apiClient';

export async function getDashboardContracts({ signal } = {}) {
    const payload = await apiRequest('/contracts?stage=all&allSubBrands=true', { signal });
    if (!Array.isArray(payload.contracts)) {
        throw new Error('The server did not return a valid contracts list');
    }
    return payload.contracts;
}
