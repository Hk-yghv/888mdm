const BUSINESS_TIME_ZONE = 'Asia/Phnom_Penh';

const parseDateParts = (value) => {
  const text = String(value || '').trim();
  const iso = text.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  const dmy = text.match(/^(\d{2})-(\d{2})-(\d{4})$/);
  const parts = iso
    ? { year: Number(iso[1]), month: Number(iso[2]), day: Number(iso[3]) }
    : dmy
      ? { year: Number(dmy[3]), month: Number(dmy[2]), day: Number(dmy[1]) }
      : null;
  if (!parts) return null;
  const date = new Date(Date.UTC(parts.year, parts.month - 1, parts.day));
  return date.getUTCFullYear() === parts.year
    && date.getUTCMonth() === parts.month - 1
    && date.getUTCDate() === parts.day
    ? parts
    : null;
};

const parseTimeParts = (value) => {
  const text = String(value || '').trim();
  const twentyFourHour = text.match(/^([01]\d|2[0-3]):([0-5]\d)$/);
  if (twentyFourHour) {
    return { hour: Number(twentyFourHour[1]), minute: Number(twentyFourHour[2]) };
  }
  const twelveHour = text.match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/i);
  if (!twelveHour) return null;
  const hour = Number(twelveHour[1]);
  const minute = Number(twelveHour[2]);
  if (hour < 1 || hour > 12 || minute > 59) return null;
  return {
    hour: (hour % 12) + (twelveHour[3].toUpperCase() === 'PM' ? 12 : 0),
    minute,
  };
};

const getCambodiaDateTime = (date) => {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: BUSINESS_TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(date);
  const values = Object.fromEntries(parts.map(({ type, value }) => [type, value]));
  return {
    year: Number(values.year),
    month: Number(values.month),
    day: Number(values.day),
    hour: Number(values.hour),
    minute: Number(values.minute),
    second: Number(values.second),
  };
};

const getPaymentDateTime = (payment) => {
  const date = parseDateParts(payment?.date);
  const time = parseTimeParts(payment?.time);
  if (date && time) return { ...date, ...time };

  const recordedAt = new Date(payment?.recordedAt);
  if (Number.isNaN(recordedAt.getTime())) return null;
  const roundedRecordedAt = new Date(Math.ceil(recordedAt.getTime() / 60000) * 60000);
  return getCambodiaDateTime(roundedRecordedAt);
};

const dateTimeTuple = ({ year, month, day, hour, minute }) => (
  (((year * 100 + month) * 100 + day) * 100 + hour) * 100 + minute
);

export const validatePaymentCheckDateTime = ({ payment, checkedDate, checkedTime }) => {
  const paidDate = parseDateParts(checkedDate);
  const paidTime = parseTimeParts(checkedTime);
  const paymentDateTime = getPaymentDateTime(payment);
  if (!paidDate || !paidTime) return 'A valid check date and time are required';
  if (!paymentDateTime) return 'The paid date and time are unavailable';
  if (dateTimeTuple({ ...paidDate, ...paidTime }) < dateTimeTuple(paymentDateTime)) {
    return 'Check date and time cannot be before the paid date and time';
  }
  return '';
};
