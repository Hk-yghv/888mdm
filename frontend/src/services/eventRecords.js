import { apiRequest } from './apiClient';

export async function listEventRecords({ date = '', fromDate = '', toDate = '' } = {}) {
    const params = new URLSearchParams();
    if (date) params.set('date', date);
    if (fromDate) params.set('fromDate', fromDate);
    if (toDate) params.set('toDate', toDate);
    const query = params.toString();
    const payload = await apiRequest(`/event-records${query ? `?${query}` : ''}`);
    if (!Array.isArray(payload.records)) {
        throw new Error('The server returned an invalid Event Record list');
    }

    return payload.records;
}

export async function getEventRecord(id) {
    const payload = await apiRequest(`/event-records/${encodeURIComponent(id)}`);
    if (!payload.record || typeof payload.record !== 'object') {
        throw new Error('The server returned an invalid Event Record');
    }
    return payload.record;
}

export async function createEventRecord(values) {
    const payload = await apiRequest('/event-records', {
        method: 'POST',
        body: JSON.stringify(values),
    });
    if (!payload.record || typeof payload.record !== 'object') {
        throw new Error('The server returned an invalid Event Record');
    }
    return payload.record;
}

export async function updateEventRecord(id, values) {
    const payload = await apiRequest(`/event-records/${encodeURIComponent(id)}`, {
        method: 'PUT',
        body: JSON.stringify(values),
    });
    if (!payload.record || typeof payload.record !== 'object') {
        throw new Error('The server returned an invalid updated Event Record');
    }
    return payload.record;
}

export async function deleteEventRecord(id) {
    const payload = await apiRequest(`/event-records/${encodeURIComponent(id)}`, {
        method: 'DELETE',
    });
    if (payload.deleted !== true) {
        throw new Error('The server did not confirm the Event Record deletion');
    }

}

export async function createEventDetail(id, values) {
    const payload = await apiRequest(`/event-records/${encodeURIComponent(id)}/details`, {
        method: 'POST',
        body: JSON.stringify(values),
    });
    if (!payload.record || typeof payload.record !== 'object') {
        throw new Error('The server returned an invalid Event Detail');
    }
    return payload.record;
}

export async function updateEventDetail(id, detailId, values) {
    const payload = await apiRequest(
        `/event-records/${encodeURIComponent(id)}/details/${encodeURIComponent(detailId)}`,
        {
            method: 'PUT',
            body: JSON.stringify(values),
        },
    );
    if (!payload.record || typeof payload.record !== 'object') {
        throw new Error('The server returned an invalid updated Event Detail');
    }
    return payload.record;
}

export async function deleteEventDetail(id, detailId) {
    const payload = await apiRequest(
        `/event-records/${encodeURIComponent(id)}/details/${encodeURIComponent(detailId)}`,
        { method: 'DELETE' },
    );
    if (payload.deleted !== true) {
        throw new Error('The server did not confirm the Event Detail deletion');
    }
}
