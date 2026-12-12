import { apiRequest } from './apiClient';

export async function createCustomerPortalCredential(customerId) {
  const payload = await apiRequest('/customer-portal/credentials', {
    method: 'POST',
    body: JSON.stringify({ customerId }),
  });
  if (typeof payload.token !== 'string' || payload.token.length < 40) {
    throw new Error('The server did not return a valid Customer QR code');
  }
  return payload.token;
}

export async function getCustomerPortalCredential(customerId) {
  const payload = await apiRequest(`/customer-portal/credentials/${encodeURIComponent(customerId)}`);
  if (typeof payload.active !== 'boolean'
    || (payload.active && (typeof payload.token !== 'string' || payload.token.length < 40))) {
    throw new Error('The server returned an invalid Customer QR status');
  }
  return payload;
}

export async function revokeCustomerPortalCredential(customerId) {
  const payload = await apiRequest(`/customer-portal/credentials/${encodeURIComponent(customerId)}`, {
    method: 'DELETE',
  });
  if (payload.revoked !== true) throw new Error('The server did not confirm revoking Customer QR access');
}
