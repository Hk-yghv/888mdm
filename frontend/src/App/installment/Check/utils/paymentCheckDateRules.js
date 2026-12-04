const BUSINESS_TIME_ZONE = 'Asia/Phnom_Penh';

const dateTuple = ({ year, month, day }) => year * 10000 + month * 100 + day;
const dateTimeTuple = ({ year, month, day, hour, minute }) => (
    (((year * 100 + month) * 100 + day) * 100 + hour) * 100 + minute
);

const formatDate = ({ year, month, day }) => (
    `${String(day).padStart(2, '0')}-${String(month).padStart(2, '0')}-${year}`
);

const parseDate = (value) => {
    if (value instanceof Date && !Number.isNaN(value.getTime())) {
        return getCambodiaDateParts(value);
    }
    const text = String(value || '').trim();
    const dmy = text.match(/^(\d{2})-(\d{2})-(\d{4})$/);
    const iso = text.match(/^(\d{4})-(\d{2})-(\d{2})$/);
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

const parseTime = (value) => {
    const text = String(value || '').trim();
    const twelveHour = text.match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/i);
    if (twelveHour) {
        const hour = Number(twelveHour[1]);
        const minute = Number(twelveHour[2]);
        if (hour < 1 || hour > 12 || minute > 59) return null;
        return {
            hour: (hour % 12) + (twelveHour[3].toUpperCase() === 'PM' ? 12 : 0),
            minute
        };
    }
    const twentyFourHour = text.match(/^([01]\d|2[0-3]):([0-5]\d)$/);
    return twentyFourHour
        ? { hour: Number(twentyFourHour[1]), minute: Number(twentyFourHour[2]) }
        : null;
};

const getCambodiaDateParts = (date) => {
    const parts = new Intl.DateTimeFormat('en-US', {
        timeZone: BUSINESS_TIME_ZONE,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        hourCycle: 'h23'
    }).formatToParts(date);
    const values = Object.fromEntries(parts.map(({ type, value }) => [type, value]));
    return {
        year: Number(values.year),
        month: Number(values.month),
        day: Number(values.day),
        hour: Number(values.hour),
        minute: Number(values.minute)
    };
};

const getPaidDateTime = (payment) => {
    const date = parseDate(payment?.date);
    const time = parseTime(payment?.time);
    if (date && time) return { ...date, ...time };
    const recordedAt = new Date(payment?.recordedAt);
    if (Number.isNaN(recordedAt.getTime())) return null;
    return getCambodiaDateParts(new Date(Math.ceil(recordedAt.getTime() / 60000) * 60000));
};

export const getPaymentCheckMinimumDate = (payment) => {
    const paidDateTime = getPaidDateTime(payment);
    return paidDateTime ? formatDate(paidDateTime) : '';
};

export const getPaymentCheckMinimumTime = (payment, checkedDate) => {
    const paidDateTime = getPaidDateTime(payment);
    const selectedDate = parseDate(checkedDate);
    return paidDateTime && selectedDate && dateTuple(paidDateTime) === dateTuple(selectedDate)
        ? formatTime(paidDateTime)
        : '';
};

export const isPaymentCheckTimeBefore = (time, minimumTime) => {
    const timeParts = parseTime(time);
    const minimumParts = parseTime(minimumTime);
    return Boolean(timeParts && minimumParts
        && timeParts.hour * 60 + timeParts.minute < minimumParts.hour * 60 + minimumParts.minute);
};

const formatTime = ({ hour, minute }) => {
    const period = hour >= 12 ? 'PM' : 'AM';
    const displayHour = hour % 12 || 12;
    return `${String(displayHour).padStart(2, '0')}:${String(minute).padStart(2, '0')} ${period}`;
};

export const getDefaultPaymentCheckDate = (payment) => {
    const today = getCambodiaDateParts(new Date());
    const minimum = getPaidDateTime(payment);
    return formatDate(minimum && dateTuple(minimum) > dateTuple(today) ? minimum : today);
};

export const getCurrentMonthPaymentDateRange = () => {
    const today = getCambodiaDateParts(new Date());
    const lastDay = new Date(Date.UTC(today.year, today.month, 0)).getUTCDate();
    return {
        fromDate: formatDate({ ...today, day: 1 }),
        toDate: formatDate({ ...today, day: lastDay })
    };
};

export const isPaymentDateInRange = (payment, fromDate, toDate) => {
    const paidDateTime = getPaidDateTime(payment);
    const from = parseDate(fromDate);
    const to = parseDate(toDate);
    if (!paidDateTime || !from || !to || dateTuple(from) > dateTuple(to)) return false;
    const paidDateKey = dateTuple(paidDateTime);
    return paidDateKey >= dateTuple(from) && paidDateKey <= dateTuple(to);
};

export const getDefaultPaymentCheckTime = (payment, checkedDate) => {
    const now = getCambodiaDateParts(new Date());
    const minimumTime = getPaymentCheckMinimumTime(payment, checkedDate);
    const minimum = parseTime(minimumTime);
    return minimum && now.hour * 60 + now.minute < minimum.hour * 60 + minimum.minute
        ? minimumTime
        : formatTime(now);
};

export const validatePaymentCheckDateTime = ({ payment, checkedDate, checkedTime }) => {
    const paidDateTime = getPaidDateTime(payment);
    const selectedDate = parseDate(checkedDate);
    const selectedTime = parseTime(checkedTime);
    if (!paidDateTime) return 'មិនអាចរកឃើញថ្ងៃ និងម៉ោង Paid សម្រាប់ផ្ទៀងផ្ទាត់បានទេ';
    if (!selectedDate || !selectedTime) return 'សូមបញ្ចូលថ្ងៃ និងម៉ោង Check ឱ្យបានត្រឹមត្រូវ';
    if (dateTimeTuple({ ...selectedDate, ...selectedTime }) < dateTimeTuple(paidDateTime)) {
        return 'ថ្ងៃ និងម៉ោង Check មិនអាចមុនថ្ងៃ និងម៉ោង Paid បានទេ';
    }
    return '';
};
