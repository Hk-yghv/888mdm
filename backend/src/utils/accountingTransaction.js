const TRANSACTION_TYPES = new Set(['income', 'expense']);
const TRANSACTION_CURRENCIES = new Set(['USD', 'KHR']);

function validationError(message) {
  const error = new Error(message);
  error.status = 400;
  return error;
}

export function isValidTransactionDate(value) {
  if (typeof value !== 'string') return false;
  const match = value.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return false;
  const [, yearText, monthText, dayText] = match;
  const year = Number(yearText);
  const month = Number(monthText);
  const day = Number(dayText);
  const parsed = new Date(0);
  parsed.setUTCHours(0, 0, 0, 0);
  parsed.setUTCFullYear(year, month - 1, day);
  return parsed.getUTCFullYear() === year
    && parsed.getUTCMonth() === month - 1
    && parsed.getUTCDate() === day;
}

export function isValidTransactionTime(value) {
  return typeof value === 'string' && /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value);
}

function readText(value, label, maxLength, required = false) {
  if (value === undefined || value === null) {
    if (required) throw validationError(`${label} is required`);
    return '';
  }
  if (typeof value !== 'string') throw validationError(`${label} must be text`);
  const text = value.trim();
  if (required && !text) throw validationError(`${label} is required`);
  if (text.length > maxLength) throw validationError(`${label} must be ${maxLength} characters or fewer`);
  return text;
}

export function normalizeAccountingTransaction(body = {}) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw validationError('Transaction details must be an object');
  }
  if (!isValidTransactionDate(body.date)) {
    throw validationError('Date must be a valid YYYY-MM-DD date');
  }
  if (!isValidTransactionTime(body.time)) {
    throw validationError('Time must be a valid 24-hour HH:mm time');
  }
  if (!TRANSACTION_TYPES.has(body.type)) {
    throw validationError('Select a valid income or expense transaction type');
  }
  const currency = body.currency === undefined ? 'USD' : body.currency;
  if (!TRANSACTION_CURRENCIES.has(currency)) {
    throw validationError('Select a valid USD or KHR currency');
  }

  const amount = Number(body.amount);
  if (!Number.isFinite(amount) || amount <= 0) {
    throw validationError('Amount must be greater than zero');
  }
  if (currency === 'KHR' && !Number.isSafeInteger(amount)) {
    throw validationError('KHR amounts must be whole Riel');
  }
  const roundedAmount = currency === 'KHR'
    ? amount
    : Math.round((amount + Number.EPSILON) * 100) / 100;
  if (roundedAmount < 0.01) throw validationError('Amount must be at least one cent');

  return {
    date: body.date,
    time: body.time,
    type: body.type,
    currency,
    fromAccount: readText(body.fromAccount ?? body.customer, 'From account', 160),
    toAccount: readText(body.toAccount, 'To account', 160),
    amount: roundedAmount,
    account: readText(body.account, 'Account / payment method', 160),
    description: readText(body.description, 'Description', 500),
    reference: readText(body.reference, 'Reference', 160),
  };
}
