const CAMBODIA_OFFSET_MS = 7 * 60 * 60 * 1000;

function getLocalDateTimeTimestamp(dateValue, timeValue) {
  const dateMatch = typeof dateValue === 'string'
    ? dateValue.match(/^(\d{4})-(\d{2})-(\d{2})$/)
    : null;
  const timeMatch = String(timeValue || '').trim().match(/^(\d{1,2}):(\d{2})(?:\s*(AM|PM))?$/i);
  if (!dateMatch || !timeMatch) return null;

  const [, yearText, monthText, dayText] = dateMatch;
  const year = Number(yearText);
  const month = Number(monthText);
  const day = Number(dayText);
  const hourInput = Number(timeMatch[1]);
  const minute = Number(timeMatch[2]);
  const meridiem = timeMatch[3]?.toUpperCase();
  const hour = meridiem
    ? (hourInput % 12) + (meridiem === 'PM' ? 12 : 0)
    : hourInput;
  const dateCheck = new Date(Date.UTC(year, month - 1, day));

  if (
    dateCheck.getUTCFullYear() !== year
    || dateCheck.getUTCMonth() !== month - 1
    || dateCheck.getUTCDate() !== day
    || hour < 0
    || hour > 23
    || (meridiem && (hourInput < 1 || hourInput > 12))
    || minute < 0
    || minute > 59
  ) {
    return null;
  }

  return Date.UTC(year, month - 1, day, hour, minute) - CAMBODIA_OFFSET_MS;
}

function getPaymentTimestamp(payment) {
  const dateValue = payment.checkedDate
    || payment.checkedAt
    || payment.date
    || payment.recordedAt;
  const timeValue = payment.checkedDate ? payment.checkedTime : '';
  const localTimestamp = getLocalDateTimeTimestamp(dateValue, timeValue);
  if (localTimestamp !== null) return localTimestamp;

  const timestamp = new Date(dateValue).getTime();
  return Number.isFinite(timestamp) ? timestamp : null;
}

export function getRedeemSortTimestamp(contract) {
  let latestPaidOffTimestamp = null;
  const rows = Array.isArray(contract.paymentSchedule?.rows)
    ? contract.paymentSchedule.rows
    : [];

  for (const row of rows) {
    if (!row || typeof row !== 'object' || !Array.isArray(row.payments)) continue;
    for (const payment of row.payments) {
      if (!payment || typeof payment !== 'object') continue;
      if (
        !['Paid', 'Paid off'].includes(payment.status)
        || (payment.kind !== 'payoff' && payment.status !== 'Paid off')
      ) {
        continue;
      }

      const timestamp = getPaymentTimestamp(payment);
      if (timestamp !== null && (latestPaidOffTimestamp === null || timestamp > latestPaidOffTimestamp)) {
        latestPaidOffTimestamp = timestamp;
      }
    }
  }

  if (latestPaidOffTimestamp !== null) return latestPaidOffTimestamp;

  const fallbackDate = contract.redemption?.requestedAt
    ?? contract.redemption?.redeemedAt
    ?? contract.createdAt;
  const fallbackTimestamp = new Date(fallbackDate).getTime();
  return Number.isFinite(fallbackTimestamp) ? fallbackTimestamp : 0;
}

export function sortRedeemedContracts(contracts) {
  return contracts.sort((left, right) => (
    getRedeemSortTimestamp(right) - getRedeemSortTimestamp(left)
    || String(right._id).localeCompare(String(left._id))
  ));
}
