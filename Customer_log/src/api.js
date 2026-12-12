const API_URL = import.meta.env.VITE_API_URL
  || `${window.location.origin}/api`;

async function request(path, options = {}) {
  let response;
  try {
    response = await fetch(`${API_URL}${path}`, {
      ...options,
      credentials: 'include',
      headers: {
        ...(options.body ? { 'Content-Type': 'application/json' } : {}),
        ...options.headers,
      },
    });
  } catch (requestError) {
    const error = new Error('មិនអាចភ្ជាប់ទៅកាន់ server បានទេ។ សូមពិនិត្យ backend/API ហើយសាកល្បងម្ដងទៀត។');
    error.cause = requestError;
    throw error;
  }
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(payload.message || `Request failed (${response.status})`);
    error.status = response.status;
    throw error;
  }
  return payload;
}

export async function signInWithQr(token) {
  const payload = await request('/customer-portal/session/qr', {
    method: 'POST',
    body: JSON.stringify({ token }),
  });
  if (payload.authenticated !== true) throw new Error('The server did not confirm Customer Portal sign-in');
}

export async function getCustomerPortalProfile() {
  const payload = await request('/customer-portal/me');
  if (!payload.customer || !Array.isArray(payload.contracts)) {
    throw new Error('The server returned an invalid Customer Portal profile');
  }
  return payload;
}

export async function signOutCustomerPortal() {
  const payload = await request('/customer-portal/session/logout', { method: 'POST' });
  if (payload.loggedOut !== true) throw new Error('The server did not confirm sign-out');
}
