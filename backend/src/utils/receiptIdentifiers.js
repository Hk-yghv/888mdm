function invalidPaymentDate() {
  const error = new Error('A valid Payment Date is required to generate a receipt number');
  error.status = 400;
  return error;
}

export function getReceiptYearSuffix(value) {
  const text = typeof value === 'string' ? value.trim() : '';
  const isoMatch = text.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  const dayFirstMatch = text.match(/^(\d{2})[-/](\d{2})[-/](\d{4})$/);
  const match = isoMatch || dayFirstMatch;
  if (!match) throw invalidPaymentDate();

  const year = Number(isoMatch ? match[1] : match[3]);
  const month = Number(match[2]);
  const day = Number(isoMatch ? match[3] : match[1]);
  const date = new Date(0);
  date.setUTCHours(0, 0, 0, 0);
  date.setUTCFullYear(year, month - 1, day);
  if (
    date.getUTCFullYear() !== year
    || date.getUTCMonth() !== month - 1
    || date.getUTCDate() !== day
  ) {
    throw invalidPaymentDate();
  }

  return String(year).slice(-2).padStart(2, '0');
}
