function validationError(message) {
  const error = new Error(message);
  error.status = 400;
  return error;
}

function readName(value, label) {
  if (typeof value !== 'string' || !value.trim()) {
    throw validationError(`${label} is required`);
  }
  const name = value.trim();
  if (name.length > 120) throw validationError(`${label} must be 120 characters or fewer`);
  return name;
}

function roundCurrency(value, currency) {
  return currency === 'KHR'
    ? Math.round(value)
    : Math.round((value + Number.EPSILON) * 100) / 100;
}

export function normalizeAccountingItem(body = {}) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw validationError('Accounting Item details must be an object');
  }
  return {
    nameEn: readName(body.nameEn, 'English name'),
    nameKh: readName(body.nameKh, 'Khmer name'),
  };
}

export function attachAccountingItemTotals(items = [], groupedTotals = []) {
  const totalsByItemId = new Map();

  for (const row of groupedTotals) {
    const itemId = String(row?._id?.itemId || '');
    const type = row?._id?.type;
    const currency = row?._id?.currency === 'KHR' ? 'KHR' : 'USD';
    const amount = Number(row?.total || 0);
    if (!itemId || (type !== 'expense' && type !== 'income') || !Number.isFinite(amount)) continue;

    const current = totalsByItemId.get(itemId) || {
      expense: { USD: 0, KHR: 0 },
      income: { USD: 0, KHR: 0 },
    };
    current[type][currency] = roundCurrency(current[type][currency] + amount, currency);
    totalsByItemId.set(itemId, current);
  }

  return items.map((item) => {
    const totals = totalsByItemId.get(String(item?._id || '')) || {
      expense: { USD: 0, KHR: 0 },
      income: { USD: 0, KHR: 0 },
    };
    return {
      ...item,
      expenseTotals: totals.expense,
      incomeTotals: totals.income,
    };
  });
}
