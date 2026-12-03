import { apiRequest } from './apiClient';

async function request(path, options = {}) {
    const payload = await apiRequest(`/calculate-schedules${path}`, options);
    if (payload.success === false) throw new Error(payload.message || 'The schedule request failed');
    return payload;
}

export async function listCalculateSchedules() {
    const payload = await request('');
    if (!Array.isArray(payload.data)) throw new Error('The server returned an invalid schedule history');
    return payload.data;
}

export async function getNextCalculateScheduleContractNumber(subBrandId) {
    if (!subBrandId) throw new Error('A Subbrand is required to generate a contract number');
    const params = new URLSearchParams({ subBrandId });
    const payload = await request(`/next-contract-number?${params}`);
    if (typeof payload.data?.contractNumber !== 'string' || !payload.data.contractNumber) {
        throw new Error('The server returned an invalid contract number');
    }
    return payload.data.contractNumber;
}

export async function saveCalculateSchedule(record, id) {
    const payload = await request(id ? `/${encodeURIComponent(id)}` : '', {
        method: id ? 'PUT' : 'POST',
        body: JSON.stringify(record),
    });
    return payload.data;
}

export async function deleteCalculateSchedule(id) {
    return request(`/${encodeURIComponent(id)}`, { method: 'DELETE' });
}
