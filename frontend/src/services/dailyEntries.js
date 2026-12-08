import { apiRequest } from './apiClient';

export async function listDailyEntrySources(type, search = '', date = '') {
  const params = new URLSearchParams();
  if (search) params.set('search', search);
  if (date) params.set('date', date);
  const suffix = params.toString() ? `?${params}` : '';
  const payload = await apiRequest(`/daily-entries/sources/${encodeURIComponent(type)}${suffix}`);
  if (!Array.isArray(payload.sources)) throw new Error('The server returned an invalid Daily Entry source list');
  return payload.sources;
}

export async function listDailyEntries(type, { fromDate = '', toDate = '' } = {}) {
  const params = new URLSearchParams({ type });
  if (fromDate) params.set('fromDate', fromDate);
  if (toDate) params.set('toDate', toDate);
  const payload = await apiRequest(`/daily-entries?${params}`);
  if (!Array.isArray(payload.entries)) throw new Error('The server returned an invalid Daily Entry list');
  return payload.entries;
}

export async function createDailyEntry(values) {
  const payload = await apiRequest('/daily-entries', {
    method: 'POST',
    body: JSON.stringify(values),
  });
  if (!payload.entry || typeof payload.entry !== 'object') {
    throw new Error('The server returned an invalid Daily Entry');
  }
  return payload.entry;
}
