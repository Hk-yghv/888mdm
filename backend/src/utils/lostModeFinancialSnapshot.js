const roundMoney = (value) => Math.round((value + Number.EPSILON) * 100) / 100;

function getDateKey(value) {
  if (value instanceof Date && Number.isFinite(value.getTime())) {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Phnom_Penh',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(value);
    const dateParts = Object.fromEntries(parts.map(({ type, value: part }) => [type, part]));
    return `${dateParts.year}-${dateParts.month}-${dateParts.day}`;
  }
  if (typeof value !== 'string') return '';
  const text = value.trim();
  const isoMatch = text.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (isoMatch) return `${isoMatch[1]}-${isoMatch[2]}-${isoMatch[3]}`;
  const dmyMatch = text.match(/^(\d{2})-(\d{2})-(\d{4})$/);
  if (!dmyMatch) return '';
  return `${dmyMatch[3]}-${dmyMatch[2]}-${dmyMatch[1]}`;
}

function getDateDayNumber(dateKey) {
  const match = String(dateKey || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return null;
  const [, year, month, day] = match.map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) {
    return null;
  }
  return Math.floor(date.getTime() / 86400000);
}

function getAmount(value) {
  const amount = Number(String(value ?? '').replace(/[$,\s]/g, ''));
  return Number.isFinite(amount) ? Math.max(0, amount) : 0;
}

function getTimeMinutes(value) {
  if (value instanceof Date && Number.isFinite(value.getTime())) {
    const parts = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Phnom_Penh',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    }).formatToParts(value);
    const timeParts = Object.fromEntries(parts.map(({ type, value: part }) => [type, part]));
    return Number(timeParts.hour) * 60 + Number(timeParts.minute);
  }
  if (typeof value !== 'string') return null;
  const text = value.trim();
  const twelveHour = text.match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/i);
  if (twelveHour) {
    const hour = Number(twelveHour[1]) % 12 + (twelveHour[3].toUpperCase() === 'PM' ? 12 : 0);
    return hour * 60 + Number(twelveHour[2]);
  }
  const twentyFourHour = text.match(/^([01]\d|2[0-3]):([0-5]\d)$/);
  if (twentyFourHour) return Number(twentyFourHour[1]) * 60 + Number(twentyFourHour[2]);
  const timestamp = new Date(text);
  return Number.isFinite(timestamp.getTime()) ? getTimeMinutes(timestamp) : null;
}

function isPaidByDate(payment, dateKey, eventTimeMinutes) {
  const paymentDate = getDateKey(payment?.checkedDate || payment?.date || payment?.recordedAt);
  if (payment?.status !== 'Paid' || !paymentDate || paymentDate > dateKey) return false;
  if (paymentDate < dateKey) return true;
  const paymentTime = getTimeMinutes(
    payment?.checkedTime || payment?.time || payment?.checkedAt || payment?.recordedAt,
  );
  return paymentTime === null || eventTimeMinutes === null || paymentTime <= eventTimeMinutes;
}

export function getLostModeFinancialSnapshot(contract, eventDate, eventTime) {
  const eventDateKey = getDateKey(eventDate);
  const eventDay = getDateDayNumber(eventDateKey);
  const eventTimeMinutes = getTimeMinutes(eventTime);
  const rows = Array.isArray(contract?.paymentSchedule?.rows)
    ? contract.paymentSchedule.rows
    : [];
  const payoffMonths = new Set();
  for (const row of rows) {
    for (const payment of Array.isArray(row.payments) ? row.payments : []) {
      if (payment.kind !== 'payoff' || !isPaidByDate(payment, eventDateKey, eventTimeMinutes)) continue;
      for (const allocation of Array.isArray(payment.allocations) ? payment.allocations : []) {
        const month = Number(allocation.month);
        if (Number.isFinite(month)) payoffMonths.add(month);
      }
    }
  }

  const snapshot = rows.reduce((result, row, index) => {
    const principal = getAmount(row.principal);
    const interest = getAmount(row.interest);
    const baseAmount = principal + interest;
    const month = Number(row.month || index + 1);
    if (payoffMonths.has(month)) return result;

    const payments = Array.isArray(row.payments) ? row.payments : [];
    const paidBase = payments
      .filter((payment) => (
        payment.kind !== 'payoff'
        && payment.kind !== 'penalty'
        && isPaidByDate(payment, eventDateKey, eventTimeMinutes)
      ))
      .reduce((total, payment) => (
        total + Math.max(0, getAmount(payment.paymentAmount) - getAmount(payment.penaltyAmount))
      ), 0);
    const paidDate = getDateKey(row.paidDate);
    const legacyPaidBase = !payments.length && paidDate && paidDate <= eventDateKey
      ? getAmount(row.customerPaid)
      : 0;
    const appliedBase = Math.min(baseAmount, payments.length ? paidBase : legacyPaidBase);
    const paidRatio = baseAmount > 0 ? appliedBase / baseAmount : 0;
    const remainingPrincipal = principal * (1 - paidRatio);
    const remainingInterest = interest * (1 - paidRatio);
    const remainingBase = Math.max(0, baseAmount - appliedBase);
    const dueDay = getDateDayNumber(getDateKey(row.dueDate));
    if (remainingBase > 0.005 && eventDay !== null && dueDay !== null && eventDay > dueDay) {
      result.lateDays = Math.max(result.lateDays, eventDay - dueDay);
    }
    result.principalAmount += remainingPrincipal;
    result.interestAmount += remainingInterest;
    return result;
  }, { lateDays: 0, principalAmount: 0, interestAmount: 0 });

  return {
    lateDays: snapshot.lateDays,
    principalAmount: roundMoney(snapshot.principalAmount),
    interestAmount: roundMoney(snapshot.interestAmount),
  };
}
