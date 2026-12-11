import { isValidTransactionDate } from './accountingTransaction.js';

const CURRENCIES = new Set(['USD', 'KHR']);

function validationError(message) {
  const error = new Error(message);
  error.status = 400;
  return error;
}

export function normalizeAccountingBusinessEntry(body = {}) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw validationError('Business entry details must be an object');
  }
  if (typeof body.itemId !== 'string' || !body.itemId.trim()) {
    throw validationError('Select an Item');
  }
  if (!isValidTransactionDate(body.fromDate) || !isValidTransactionDate(body.toDate)) {
    throw validationError('From Date and To Date must be valid YYYY-MM-DD dates');
  }
  if (body.fromDate > body.toDate) {
    throw validationError('From Date must be on or before To Date');
  }
  const currency = body.currency === undefined ? 'USD' : body.currency;
  if (!CURRENCIES.has(currency)) throw validationError('Select USD or KHR currency');

  const amount = Number(body.amount);
  if (!Number.isFinite(amount) || amount <= 0) {
    throw validationError('Amount must be greater than zero');
  }
  if (currency === 'KHR' && !Number.isSafeInteger(amount)) {
    throw validationError('KHR amounts must be whole Riel');
  }

  return {
    itemId: body.itemId.trim(),
    fromDate: body.fromDate,
    toDate: body.toDate,
    currency,
    amount: currency === 'KHR' ? amount : Math.round((amount + Number.EPSILON) * 100) / 100,
  };
}
