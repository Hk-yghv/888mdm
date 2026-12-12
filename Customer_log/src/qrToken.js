const TOKEN_PATTERN = /^[A-Za-z0-9_-]{40,100}$/;

export function getCustomerPortalToken(value) {
  const text = typeof value === 'string' ? value.trim() : '';
  let token = '';

  try {
    token = new URL(text, 'https://customer-portal.local').searchParams.get('token') || '';
  } catch {
    token = '';
  }

  if (!token && TOKEN_PATTERN.test(text)) token = text;
  if (!TOKEN_PATTERN.test(token)) {
    throw new Error('QR Code នេះមិនត្រឹមត្រូវទេ។ សូមប្រើ QR Code របស់ Customer Portal។');
  }
  return token;
}
