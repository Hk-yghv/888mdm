function roundMoney(value) {
  return Math.round((Number(value) + Number.EPSILON) * 100) / 100;
}

function getDateDayNumber(value) {
  const text = String(value || '').trim();
  const isoMatch = text.match(/^(\d{4})-(\d{2})-(\d{2})(?:$|T)/);
  const dayFirstMatch = text.match(/^(\d{2})[-/](\d{2})[-/](\d{4})$/);
  const match = isoMatch || dayFirstMatch;
  if (!match) return null;
  const year = Number(isoMatch ? match[1] : match[3]);
  const month = Number(match[2]);
  const day = Number(isoMatch ? match[3] : match[1]);
  const date = new Date(Date.UTC(year, month - 1, day));
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return null;
  return Math.floor(date.getTime() / 86400000);
}

function getCambodiaDate() {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Phnom_Penh',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date());
  const values = Object.fromEntries(parts.map(({ type, value }) => [type, value]));
  return `${values.year}-${values.month}-${values.day}`;
}

function getPaidLateDetails(row, dailyPenaltyAmount) {
  const dueDay = getDateDayNumber(row.dueDate);
  if (dueDay === null) return { lateDays: 0, penaltyDays: 0, penalty: 0, hasPayments: false };

  const waivedDays = Number(row.penaltyWaivedDays) || 0;
  const payments = (Array.isArray(row.payments) ? row.payments : []).filter((payment) => (
    ['Paid', 'Paid off'].includes(payment.status)
    && payment.type !== 'penalty'
    && payment.type !== 'payoff'
  ));
  const paidDays = payments
    .map((payment) => getDateDayNumber(payment.date))
    .filter((day) => day !== null);
  const recordedPaidDay = getDateDayNumber(row.paidDate);
  if (recordedPaidDay !== null) paidDays.push(recordedPaidDay);
  const lateDays = Math.max(0, ...paidDays.map((day) => day - dueDay));
  const details = payments.map((payment) => {
    const paidDay = getDateDayNumber(payment.date) ?? recordedPaidDay;
    const lateDaysAtPayment = Math.max(0, paidDay === null ? lateDays : paidDay - dueDay);
    const recordedDays = Number(payment.penaltyDays);
    const penaltyDays = Number.isFinite(recordedDays)
      ? Math.max(0, recordedDays)
      : Math.max(0, lateDaysAtPayment - waivedDays);
    const recordedAmount = Number(payment.penaltyAmount);
    const penalty = Number.isFinite(recordedAmount)
      ? Math.max(0, recordedAmount)
      : roundMoney(penaltyDays * dailyPenaltyAmount);
    return { penaltyDays, penalty };
  });

  return {
    lateDays,
    penaltyDays: details.length
      ? details.reduce((total, item) => total + item.penaltyDays, 0)
      : Math.max(Number(row.penaltyDays) || 0, lateDays - waivedDays),
    penalty: details.length
      ? roundMoney(details.reduce((total, item) => total + item.penalty, 0))
      : Number(row.penalty) || roundMoney(Math.max(Number(row.penaltyDays) || 0, lateDays - waivedDays) * dailyPenaltyAmount),
    hasPayments: details.length > 0,
  };
}

export function getScheduleAmounts(row, configuredDailyPenaltyAmount = 1, today = getCambodiaDate()) {
  const configuredRate = Number(configuredDailyPenaltyAmount);
  const dailyPenaltyAmount = Number.isFinite(configuredRate) && configuredRate >= 0 ? configuredRate : 1;
  const principal = Number(row.principal) || 0;
  const interest = Number(row.interest) || 0;
  const customerPaid = Number(row.customerPaid) || 0;
  const penaltyPaid = (Array.isArray(row.payments) ? row.payments : [])
    .filter((payment) => payment.status === 'Paid' && payment.type === 'penalty')
    .reduce((total, payment) => total + (Number(payment.amount) || 0), 0);
  const totalPaid = roundMoney(customerPaid + penaltyPaid);
  const waivedDays = Number(row.penaltyWaivedDays) || 0;
  const baseAmount = principal + interest;
  const outstandingBeforePenalty = Math.max(0, baseAmount - customerPaid);
  const dueDay = getDateDayNumber(row.dueDate);
  const todayDay = getDateDayNumber(today);
  const daysFromDue = dueDay === null || todayDay === null ? null : dueDay - todayDay;
  const paidDetails = getPaidLateDetails(row, dailyPenaltyAmount);
  const lateDays = outstandingBeforePenalty > 0
    ? daysFromDue !== null && daysFromDue < 0 ? Math.abs(daysFromDue) : 0
    : paidDetails.lateDays;
  const penaltyDays = outstandingBeforePenalty > 0
    ? Math.max(Number(row.penaltyDays) || 0, lateDays - waivedDays)
    : paidDetails.penaltyDays;
  const penalty = outstandingBeforePenalty > 0
    ? roundMoney(penaltyDays * dailyPenaltyAmount)
    : paidDetails.hasPayments
      ? paidDetails.penalty
      : Number(row.penalty) || roundMoney(penaltyDays * dailyPenaltyAmount);
  const totalDue = roundMoney(baseAmount + penalty);

  return {
    principal,
    interest,
    customerPaid,
    totalPaid,
    penaltyPaid: roundMoney(penaltyPaid),
    lateDays,
    penaltyDays,
    penalty,
    waivedDays,
    waivedAmount: roundMoney(waivedDays * dailyPenaltyAmount),
    totalDue,
    remainingDue: roundMoney(Math.max(0, totalDue - totalPaid)),
    hasPendingPayment: (Array.isArray(row.payments) ? row.payments : [])
      .some((payment) => payment.status === 'Pending Paid'),
  };
}
