const asAmount = (value) => {
  const amount = Number(value);
  return Number.isFinite(amount) ? amount : 0;
};

const roundMoney = (value) => Math.round((value + Number.EPSILON) * 100) / 100;

export function getDailyEntrySourceDate(value) {
  if (value === null || value === undefined || value === '') return '';
  if (typeof value === 'string') {
    const text = value.trim();
    const isoDate = text.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (isoDate) {
      const [, yearText, monthText, dayText] = isoDate;
      const year = Number(yearText);
      const month = Number(monthText);
      const day = Number(dayText);
      const parsed = new Date(Date.UTC(year, month - 1, day));
      if (parsed.getUTCFullYear() === year && parsed.getUTCMonth() === month - 1 && parsed.getUTCDate() === day) {
        return text;
      }
      return '';
    }

    const dayFirstDate = text.match(/^(\d{2})-(\d{2})-(\d{4})$/);
    if (dayFirstDate) {
      const [, dayText, monthText, yearText] = dayFirstDate;
      const year = Number(yearText);
      const month = Number(monthText);
      const day = Number(dayText);
      const parsed = new Date(Date.UTC(year, month - 1, day));
      if (parsed.getUTCFullYear() === year && parsed.getUTCMonth() === month - 1 && parsed.getUTCDate() === day) {
        return `${yearText}-${monthText}-${dayText}`;
      }
      return '';
    }
  }

  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Phnom_Penh',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);
  const values = Object.fromEntries(parts.map(({ type, value: partValue }) => [type, partValue]));
  return `${values.year}-${values.month}-${values.day}`;
}

export function dailyEntrySourceMatchesDate(sourceDate, recordedAt, selectedDate) {
  return getDailyEntrySourceDate(sourceDate || recordedAt) === selectedDate;
}

export function getDailyEntryScheduleTotals(rows = []) {
  const totals = rows.reduce((result, row) => ({
    principal: result.principal + asAmount(row.principal),
    interest: result.interest + asAmount(row.interest),
    latePenalty: result.latePenalty + asAmount(row.penalty),
  }), { principal: 0, interest: 0, latePenalty: 0 });
  totals.principal = roundMoney(totals.principal);
  totals.interest = roundMoney(totals.interest);
  totals.latePenalty = roundMoney(totals.latePenalty);
  totals.total = roundMoney(totals.principal + totals.interest + totals.latePenalty);
  return totals;
}

export function groupDailyEntryPaymentRows(rows) {
  const sources = new Map();
  for (const row of rows) {
    let source = sources.get(row.contractId);
    if (!source) {
      source = {
        contractId: row.contractId,
        contractNumber: row.contractNumber || '',
        customer: {
          customerId: row.customerId || '',
          nameEn: row.nameEn || '',
          nameKh: row.nameKh || '',
          brand: row.brand || '',
          subBrand: row.subBrand || '',
        },
        payments: [],
      };
      sources.set(row.contractId, source);
    }
    source.payments.push({
      installment: Number(row.installment),
      principal: asAmount(row.principal),
      interest: asAmount(row.interest),
      latePenalty: asAmount(row.latePenalty),
      total: asAmount(row.total),
      payment: row.payment || {},
    });
  }
  return [...sources.values()];
}
