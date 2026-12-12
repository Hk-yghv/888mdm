import { apiRequest } from './apiClient';

export async function listAccountingTransactions({
  fromDate = '',
  toDate = '',
  type = '',
  signal,
} = {}) {
  const params = new URLSearchParams();
  if (fromDate) params.set('fromDate', fromDate);
  if (toDate) params.set('toDate', toDate);
  if (type) params.set('type', type);
  const suffix = params.toString() ? `?${params}` : '';
  const payload = await apiRequest(`/accounting/transactions${suffix}`, { signal });
  if (!Array.isArray(payload.entries)) {
    throw new Error('The server returned an invalid Accounting Transactions list');
  }
  return payload.entries;
}

export async function createAccountingTransaction(values) {
  const payload = await apiRequest('/accounting/transactions', {
    method: 'POST',
    body: JSON.stringify(values),
  });
  if (!payload.entry || typeof payload.entry !== 'object') {
    throw new Error('The server returned an invalid Accounting Receipt');
  }
  return payload.entry;
}

export async function updateAccountingTransaction(id, values) {
  const payload = await apiRequest(`/accounting/transactions/${encodeURIComponent(id)}`, {
    method: 'PUT',
    body: JSON.stringify(values),
  });
  if (!payload.entry || typeof payload.entry !== 'object') {
    throw new Error('The server returned an invalid Accounting Receipt');
  }
  return payload.entry;
}

export async function deleteAccountingTransaction(id) {
  const payload = await apiRequest(`/accounting/transactions/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
  if (payload.deleted !== true) throw new Error('The server did not confirm deleting the receipt');
}
