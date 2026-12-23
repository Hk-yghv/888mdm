import { isValidTransactionDate } from './accountingTransaction.js';

const CURRENCIES = new Set(['USD', 'KHR']);
const INCOME_BREAKDOWN_FIELDS = [
  ['principal', 'ប្រាក់ដើម'],
  ['interest', 'ការប្រាក់'],
  ['latePenalty', 'ពិន័យយឺត'],
  ['nonCompliancePenalty', 'ពិន័យធ្វើខុសលក្ខណ្ឌ'],
  ['systemFee', 'System Fee'],
];

function validationError(message) {
  const error = new Error(message);
  error.status = 400;
  return error;
}

function roundCurrency(value, currency) {
  return currency === 'KHR'
    ? value
    : Math.round((value + Number.EPSILON) * 100) / 100;
}

function parseNonNegativeAmount(rawValue, currency, label) {
  if (rawValue === undefined || rawValue === null || String(rawValue).trim() === '') return 0;
  const amount = Number(rawValue);
  if (!Number.isFinite(amount) || amount < 0) {
    throw validationError(`${label} must be zero or greater`);
  }
  if (currency === 'KHR' && !Number.isSafeInteger(amount)) {
    throw validationError('KHR amounts must be whole Riel');
  }
  return roundCurrency(amount, currency);
}

function normalizeOtherItems(rawOtherItems, currency) {
  if (rawOtherItems === undefined || rawOtherItems === null) return [];
  if (!Array.isArray(rawOtherItems)) {
    throw validationError('Other income items must be a list');
  }

  const normalized = [];
  for (const item of rawOtherItems) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) {
      throw validationError('Each other income item must include a name and amount');
    }
    const name = String(item.name || '').trim();
    const rawAmount = item.amount;
    const isEmptyAmount = rawAmount === undefined || rawAmount === null || String(rawAmount).trim() === '';
    if (!name && isEmptyAmount) continue;

    if (!name) {
      throw validationError('សូមបញ្ចូលឈ្មោះសម្រាប់ចំណូលផ្សេងៗ');
    }
    if (name.length > 120) {
      throw validationError('Other income item name must be 120 characters or fewer');
    }
    const amount = Number(rawAmount);
    if (!Number.isFinite(amount) || amount <= 0) {
      throw validationError(`សូមបញ្ចូលទឹកប្រាក់ត្រឹមត្រូវសម្រាប់ "${name}"`);
    }
    if (currency === 'KHR' && !Number.isSafeInteger(amount)) {
      throw validationError('KHR amounts must be whole Riel');
    }
    normalized.push({
      name,
      amount: roundCurrency(amount, currency),
    });
  }
  return normalized;
}

export function normalizeAccountingBusinessEntry(body = {}, options = {}) {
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

  const isIncome = options.type === 'income';
  const hasIncomeBreakdown = isIncome || INCOME_BREAKDOWN_FIELDS.some(([field]) => body[field] !== undefined)
    || Array.isArray(body.otherItems);

  if (hasIncomeBreakdown && isIncome) {
    const breakdown = {};
    let total = 0;
    for (const [field, label] of INCOME_BREAKDOWN_FIELDS) {
      const value = parseNonNegativeAmount(body[field], currency, label);
      breakdown[field] = value;
      total += value;
    }
    const otherItems = normalizeOtherItems(body.otherItems, currency);
    for (const item of otherItems) {
      total += item.amount;
    }
    const roundedTotal = roundCurrency(total, currency);
    if (!Number.isFinite(roundedTotal) || roundedTotal <= 0) {
      throw validationError('សូមបញ្ចូលចំណូលយ៉ាងតិចមួយប្រភេទឱ្យបានច្រើនជាង 0');
    }

    return {
      itemId: body.itemId.trim(),
      fromDate: body.fromDate,
      toDate: body.toDate,
      currency,
      amount: roundedTotal,
      ...breakdown,
      otherItems,
    };
  }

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
    amount: roundCurrency(amount, currency),
  };
}
