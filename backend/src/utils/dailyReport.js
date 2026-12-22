export const DAILY_REPORT_FIELDS = {
  stock: [
    'renewalCustomerCount',
    'renewalAmount',
    'newCustomerCount',
    'newAmount',
  ],
  redeem: [
    'payoffCustomerCount',
    'payoffPrincipalAmount',
    'principalPaymentCustomerCount',
    'principalPaymentAmount',
  ],
  lostUnlost: [
    'lostCustomerCount',
    'lostAmount',
    'unlostCustomerCount',
    'unlostAmount',
  ],
};

function validationError(message) {
  const error = new Error(message);
  error.status = 400;
  return error;
}

export function isValidDailyReportDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

export function parseDailyReportPayload(body = {}) {
  const { type, date } = body;
  const fields = DAILY_REPORT_FIELDS[type];
  if (!fields) throw validationError('A valid Daily Report type is required');
  if (!isValidDailyReportDate(date)) throw validationError('A valid Report Date is required');

  const values = { type, date };
  fields.forEach((field) => {
    const value = Number(body[field]);
    const isCount = field.endsWith('CustomerCount');
    if (!Number.isFinite(value) || value < 0 || (isCount && !Number.isSafeInteger(value))) {
      throw validationError(`A valid non-negative ${isCount ? 'customer count' : 'amount'} is required`);
    }
    values[field] = isCount ? value : Math.round((value + Number.EPSILON) * 100) / 100;
  });

  return values;
}
