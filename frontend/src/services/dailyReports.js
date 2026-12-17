import { apiRequest } from './apiClient';

export async function listDailyReports(type, { fromDate = '', toDate = '' } = {}) {
  const params = new URLSearchParams({ type });
  if (fromDate) params.set('fromDate', fromDate);
  if (toDate) params.set('toDate', toDate);
  const payload = await apiRequest(`/daily-reports?${params}`);
  if (!Array.isArray(payload.entries)) throw new Error('The server returned an invalid Daily Report list');
  return payload.entries;
}

export async function createDailyReport(values) {
  const payload = await apiRequest('/daily-reports', {
    method: 'POST',
    body: JSON.stringify(values),
  });
  if (!payload.entry || typeof payload.entry !== 'object') {
    throw new Error('The server returned an invalid Daily Report');
  }
  return payload.entry;
}

export async function updateDailyReport(id, values) {
  const payload = await apiRequest(`/daily-reports/${encodeURIComponent(id)}`, {
    method: 'PUT',
    body: JSON.stringify(values),
  });
  if (!payload.entry || typeof payload.entry !== 'object') {
    throw new Error('The server returned an invalid Daily Report');
  }
  return payload.entry;
}

export async function deleteDailyReport(id, type) {
  const params = new URLSearchParams({ type });
  const payload = await apiRequest(`/daily-reports/${encodeURIComponent(id)}?${params}`, {
    method: 'DELETE',
  });
  if (payload.deleted !== true) throw new Error('The server did not confirm the Daily Report deletion');
}
