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

export async function signInWithQr(qrPayload) {
  const payload = await request('/customer-portal/session/qr', {
    method: 'POST',
    body: JSON.stringify({ qrPayload }),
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

async function telegramRequest(path, options = {}) {
  const initData = window.Telegram?.WebApp?.initData;
  if (!initData) throw new Error('សូមបើក Mini App តាមប៊ូតុង Login ក្នុង Telegram bot។');
  return request(`/customer-portal/telegram${path}`, {
    ...options,
    headers: {
      ...options.headers,
      'X-Telegram-Init-Data': initData,
    },
  });
}

export async function lookupTelegramCustomer({ token, customerId }) {
  const payload = await telegramRequest('/lookup', {
    method: 'POST',
    body: JSON.stringify(token ? { qrPayload: token } : { customerId }),
  });
  if (typeof payload.challengeId !== 'string' || !payload.customer) {
    throw new Error('The server returned an invalid customer confirmation');
  }
  return payload;
}

export async function confirmTelegramCustomer(challengeId) {
  const payload = await telegramRequest('/confirm', {
    method: 'POST',
    body: JSON.stringify({ challengeId }),
  });
  if (payload.contactRequested !== true) {
    throw new Error('The server did not confirm the phone-number request');
  }
}

export async function cancelTelegramCustomer(challengeId) {
  const payload = await telegramRequest('/cancel', {
    method: 'POST',
    body: JSON.stringify({ challengeId }),
  });
  if (payload.cancelled !== true) throw new Error('The server did not confirm cancelling sign-in');
}

export async function getTelegramPortalSession() {
  const payload = await telegramRequest('/session');
  if (typeof payload.authenticated !== 'boolean') {
    throw new Error('The server returned an invalid Telegram sign-in status');
  }
  return payload;
}
