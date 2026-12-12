import { apiRequest } from './apiClient';

export async function listCustomerContractDocuments({ signal } = {}) {
  const payload = await apiRequest('/customer-contracts', { signal });
  if (!Array.isArray(payload.contracts)) {
    throw new Error('The server returned an invalid Customer Contract list');
  }
  return payload.contracts;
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
