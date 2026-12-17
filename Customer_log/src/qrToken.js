const TOKEN_PATTERN = /^[A-Za-z0-9_-]{40,100}$/;
const ENCRYPTED_QR_PATTERN = /^[A-Za-z0-9_-]{10,40}\.[A-Za-z0-9_-]{10,40}\.[A-Za-z0-9_-]{40,100}$/;

export function getCustomerPortalToken(value) {
  const text = typeof value === 'string' ? value.trim() : '';
  let token = '';

  try {
    const params = new URL(text, 'https://customer-portal.local').searchParams;
    token = params.get('qr') || params.get('token') || '';
  } catch {
    token = '';
  }

  if (!token && TOKEN_PATTERN.test(text)) token = text;
  if (!TOKEN_PATTERN.test(token) && !ENCRYPTED_QR_PATTERN.test(token)) {
    throw new Error('QR Code នេះមិនត្រឹមត្រូវទេ។ សូមប្រើ QR Code របស់ Customer Portal។');
  }
  return token;
}
