function getPaymentDateTimestamp(contract) {
  const paymentDate = contract.disbursement?.date;
  if (!paymentDate) return 0;
  if (paymentDate instanceof Date) return paymentDate.getTime();

  const value = String(paymentDate).trim();
  const dayFirst = value.match(/^(\d{2})[-/](\d{2})[-/](\d{4})$/);
  const yearFirst = value.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  const dateTimestamp = dayFirst
    ? Date.UTC(Number(dayFirst[3]), Number(dayFirst[2]) - 1, Number(dayFirst[1]))
    : yearFirst
      ? Date.UTC(Number(yearFirst[1]), Number(yearFirst[2]) - 1, Number(yearFirst[3]))
      : Date.parse(value);
  if (!Number.isFinite(dateTimestamp)) return 0;

  const time = String(contract.disbursement?.time || '').trim();
  const timeParts = time.match(/^(\d{1,2}):(\d{2})(?:\s*(AM|PM))?$/i);
  if (!timeParts) return dateTimestamp;
  let hours = Number(timeParts[1]);
  const minutes = Number(timeParts[2]);
  if (minutes > 59 || hours > 24) return dateTimestamp;
  if (timeParts[3]) {
    hours = (hours % 12) + (timeParts[3].toUpperCase() === 'PM' ? 12 : 0);
  }
  return dateTimestamp + (hours * 60 + minutes) * 60 * 1000;
}

export function sortActivatedContracts(contracts) {
  return [...contracts].sort((left, right) => (
    getPaymentDateTimestamp(right) - getPaymentDateTimestamp(left)
    || new Date(right.createdAt || 0) - new Date(left.createdAt || 0)
    || String(right._id || '').localeCompare(String(left._id || ''))
  ));
}
