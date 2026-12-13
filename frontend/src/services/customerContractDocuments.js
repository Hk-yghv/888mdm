import { apiRequest } from './apiClient';

export async function listCustomerContractDocuments({ signal } = {}) {
  const payload = await apiRequest('/customer-contracts', { signal });
  if (!Array.isArray(payload.contracts)) {
    throw new Error('The server returned an invalid Customer Contract list');
  }
  return payload.contracts;
}

export async function getCustomerContractDocument(id, { signal } = {}) {
  const payload = await apiRequest(`/customer-contracts/${encodeURIComponent(id)}`, { signal });
  if (!payload.contract || typeof payload.contract !== 'object') {
    throw new Error('The server returned an invalid Customer Contract');
  }
  return payload.contract;
}

export async function createCustomerContractDocument(values) {
  const payload = await apiRequest('/customer-contracts', {
    method: 'POST',
    body: JSON.stringify(values),
  });
  if (!payload.contract || typeof payload.contract !== 'object') {
    throw new Error('The server returned an invalid Customer Contract');
  }
  return payload.contract;
}

export async function updateCustomerContractDocument(id, values) {
  const payload = await apiRequest(`/customer-contracts/${encodeURIComponent(id)}`, {
    method: 'PUT',
    body: JSON.stringify(values),
  });
  if (!payload.contract || typeof payload.contract !== 'object') {
    throw new Error('The server returned an invalid updated Customer Contract');
  }
  return payload.contract;
}

export async function deleteCustomerContractDocument(id) {
  return apiRequest(`/customer-contracts/${encodeURIComponent(id)}`, { method: 'DELETE' });
}
