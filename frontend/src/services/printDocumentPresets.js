import { apiRequest } from './apiClient';

export async function listPrintDocumentPresets(options = {}) {
    const params = new URLSearchParams();
    if (options.order) params.set('order', options.order);
    const payload = await apiRequest(`/print-document-presets${params.toString() ? `?${params}` : ''}`);
    if (!Array.isArray(payload.presets)) {
        throw new Error('The server returned an invalid print preset list');
    }
    return payload.presets;
}

export async function createPrintDocumentPreset(values) {
    const payload = await apiRequest('/print-document-presets', {
        method: 'POST',
        body: JSON.stringify(values),
    });
    if (!payload.preset?._id) throw new Error('The server did not return the saved print preset');
    return payload.preset;
}

export async function updatePrintDocumentPreset(id, values) {
    const payload = await apiRequest(`/print-document-presets/${encodeURIComponent(id)}`, {
        method: 'PUT',
        body: JSON.stringify(values),
    });
    if (!payload.preset?._id) throw new Error('The server did not return the updated print preset');
    return payload.preset;
}

export async function deletePrintDocumentPreset(id) {
    return apiRequest(`/print-document-presets/${encodeURIComponent(id)}`, { method: 'DELETE' });
}
