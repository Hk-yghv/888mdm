const DEFAULT_TIME_ZONE = 'Asia/Phnom_Penh';

const parseDateParts = (value) => {
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    const parts = getDateTimeInTimeZone(value, DEFAULT_TIME_ZONE);
    return { year: parts.year, month: parts.month, day: parts.day };
  }
  const text = String(value || '').trim();
  const dmy = text.match(/^(\d{2})-(\d{2})-(\d{4})$/);
  const iso = text.match(/^(\d{4})-(\d{2})-(\d{2})(?:T.*)?$/);
  if (iso && text.includes('T')) {
    const date = new Date(text);
    if (Number.isNaN(date.getTime())) return null;
    const parts = getDateTimeInTimeZone(date, DEFAULT_TIME_ZONE);
    return { year: parts.year, month: parts.month, day: parts.day };
  }
  const parts = dmy
    ? { year: Number(dmy[3]), month: Number(dmy[2]), day: Number(dmy[1]) }
    : iso
      ? { year: Number(iso[1]), month: Number(iso[2]), day: Number(iso[3]) }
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
  const match = String(value || '').trim().match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/i);
  if (!match) return null;
  const hour = Number(match[1]);
  const minute = Number(match[2]);
  if (hour < 1 || hour > 12 || minute > 59) return null;
  return {
    hour: (hour % 12) + (match[3].toUpperCase() === 'PM' ? 12 : 0),
    minute,
  };
};

const dateTuple = ({ year, month, day }) => year * 10000 + month * 100 + day;
const dateTimeTuple = ({ year, month, day, hour, minute }) => (
  (((year * 100 + month) * 100 + day) * 100 + hour) * 100 + minute
);

const getDateTimeInTimeZone = (date, timeZone) => {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(date);
  const values = Object.fromEntries(parts.map(({ type, value }) => [type, value]));
  return {
    year: Number(values.year),
    month: Number(values.month),
    day: Number(values.day),
    hour: Number(values.hour),
    minute: Number(values.minute),
  };
};

const parseSubmittedDateTime = (date, time) => {
  const dateParts = parseDateParts(date);
  const timeParts = parseTimeParts(time);
  return dateParts && timeParts ? { ...dateParts, ...timeParts } : null;
};

const getRequestDateTime = (contract) => {
  const requestDate = parseDateParts(contract?.registrationDate?.date);
  const requestTime = parseTimeParts(contract?.registrationDate?.time);
  const requestDateTime = requestDate
    ? { ...requestDate, ...(requestTime || { hour: 0, minute: 0 }) }
    : null;
  const createdAt = new Date(contract?.createdAt);
  const createdDateTime = Number.isNaN(createdAt.getTime())
    ? null
    : getDateTimeInTimeZone(new Date(Math.ceil(createdAt.getTime() / 60000) * 60000), DEFAULT_TIME_ZONE);

  if (!requestDateTime) return createdDateTime;
  if (!createdDateTime || dateTimeTuple(requestDateTime) >= dateTimeTuple(createdDateTime)) {
    return requestDateTime;
  }
  return createdDateTime;
};

export const validateContractActionDates = ({
  action,
  date,
  time,
  contract,
}) => {
  const submittedDate = parseDateParts(date);
  if (!submittedDate) return 'A valid action date is required';

  if (action === 'approve') {
    const submittedDateTime = parseSubmittedDateTime(date, time);
    const requestDateTime = getRequestDateTime(contract);
    if (!submittedDateTime || !requestDateTime) {
      return 'A valid request date and action time are required';
    }
    if (dateTimeTuple(submittedDateTime) < dateTimeTuple(requestDateTime)) {
      return 'Approval date and time cannot be before the request time';
    }
  }

  if (action === 'enrole') {
    const approvalDate = parseDateParts(contract?.approval?.date);
    if (!approvalDate) return 'The contract approval date is unavailable';
    if (dateTuple(submittedDate) < dateTuple(approvalDate)) {
      return 'Enrolment date cannot be before the approval date';
    }
  }

  if (action === 'disburse') {
    const enrollmentDate = parseDateParts(contract?.enrollment?.date);
    const approvalDate = parseDateParts(contract?.approval?.date);
    const approvalTime = parseTimeParts(contract?.approval?.time || '12:00 AM');
    const submittedDateTime = parseSubmittedDateTime(date, time);
    if (!enrollmentDate) return 'The contract enrolment date is unavailable';
    if (!approvalDate || !approvalTime || !submittedDateTime) {
      return 'The contract approval date and time are unavailable';
    }
    if (dateTuple(submittedDate) < dateTuple(enrollmentDate)) {
      return 'Payment date cannot be before the enrolment date';
    }
    if (dateTimeTuple(submittedDateTime) < dateTimeTuple({ ...approvalDate, ...approvalTime })) {
      return 'Payment date and time cannot be before the approval date and time';
    }
  }

  return '';
};
