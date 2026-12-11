import { apiRequest } from './apiClient';

function requireList(payload, key, label) {
    if (!Array.isArray(payload[key])) throw new Error(`The server returned an invalid ${label} list`);
    return payload[key];
}

export async function listAccountingItems() {
    const payload = await apiRequest('/accounting/items', { subBrandContext: false });
    return requireList(payload, 'items', 'Accounting Items');
}

export async function createAccountingItem(values) {
    const payload = await apiRequest('/accounting/items', {
        method: 'POST',
        subBrandContext: false,
        body: JSON.stringify(values),
    });
    if (!payload.item || typeof payload.item !== 'object') throw new Error('The server returned an invalid Accounting Item');
    return payload.item;
}

export async function updateAccountingItem(id, values) {
    const payload = await apiRequest(`/accounting/items/${encodeURIComponent(id)}`, {
        method: 'PUT',
        subBrandContext: false,
        body: JSON.stringify(values),
    });
    if (!payload.item || typeof payload.item !== 'object') throw new Error('The server returned an invalid Accounting Item');
    return payload.item;
}

export async function deleteAccountingItem(id) {
    const payload = await apiRequest(`/accounting/items/${encodeURIComponent(id)}`, {
        method: 'DELETE',
        subBrandContext: false,
    });
    if (payload.deleted !== true) throw new Error('The server did not confirm deleting the Item');
}

export async function listAccountingBusinessEntries(type) {
    const payload = await apiRequest(`/accounting/business-${type}`);
    return requireList(payload, 'entries', `Business ${type}`);
}

export async function createAccountingBusinessEntry(type, values) {
    const payload = await apiRequest(`/accounting/business-${type}`, {
        method: 'POST',
        body: JSON.stringify(values),
    });
    if (!payload.entry || typeof payload.entry !== 'object') throw new Error('The server returned an invalid business record');
    return payload.entry;
}

export async function updateAccountingBusinessEntry(type, id, values) {
    const payload = await apiRequest(`/accounting/business-${type}/${encodeURIComponent(id)}`, {
        method: 'PUT',
        body: JSON.stringify(values),
    });
    if (!payload.entry || typeof payload.entry !== 'object') throw new Error('The server returned an invalid business record');
    return payload.entry;
}

export async function deleteAccountingBusinessEntry(type, id) {
    const payload = await apiRequest(`/accounting/business-${type}/${encodeURIComponent(id)}`, {
        method: 'DELETE',
    });
    if (payload.deleted !== true) throw new Error('The server did not confirm deleting the business record');
}
