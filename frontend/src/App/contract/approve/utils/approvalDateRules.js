const BUSINESS_TIME_ZONE = 'Asia/Phnom_Penh';

const formatDateParts = ({ year, month, day }) => (
    `${String(day).padStart(2, '0')}-${String(month).padStart(2, '0')}-${year}`
);

const getBusinessDateTimeParts = (date) => {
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

export const parseDateParts = (value) => {
    if (value instanceof Date && !Number.isNaN(value.getTime())) {
        return getBusinessDateTimeParts(value);
    }

    const text = String(value || '').trim();
    const dmy = text.match(/^(\d{2})-(\d{2})-(\d{4})$/);
    const iso = text.match(/^(\d{4})-(\d{2})-(\d{2})(?:T.*)?$/);
    if (iso && text.includes('T')) {
        const date = new Date(text);
        if (Number.isNaN(date.getTime())) return null;
        return getBusinessDateTimeParts(date);
    }
    const parsed = dmy
        ? { year: Number(dmy[3]), month: Number(dmy[2]), day: Number(dmy[1]) }
        : iso
            ? { year: Number(iso[1]), month: Number(iso[2]), day: Number(iso[3]) }
            : null;

    if (!parsed) return null;
    const date = new Date(parsed.year, parsed.month - 1, parsed.day);
    return date.getFullYear() === parsed.year
        && date.getMonth() === parsed.month - 1
        && date.getDate() === parsed.day
        ? parsed
        : null;
};

const dateKey = (parts) => parts.year * 10000 + parts.month * 100 + parts.day;
const dateTimeKey = ({ year, month, day, hour, minute }) => (
    (((year * 100 + month) * 100 + day) * 100 + hour) * 100 + minute
);
const ceilToMinute = (date) => new Date(Math.ceil(date.getTime() / 60000) * 60000);

const parseTimeParts = (value) => {
    const match = String(value || '').trim().match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/i);
    if (!match) return null;
    const hour = Number(match[1]);
    const minute = Number(match[2]);
    if (hour < 1 || hour > 12 || minute > 59) return null;
    return {
        hour: (hour % 12) + (match[3].toUpperCase() === 'PM' ? 12 : 0),
        minute
    };
};

const getRequestDateTime = (itemData) => {
    const requestDate = parseDateParts(itemData?.registrationDate?.date);
    const requestTime = parseTimeParts(itemData?.registrationDate?.time);
    if (requestDate) {
        return { ...requestDate, ...(requestTime || { hour: 0, minute: 0 }) };
    }

    const createdAt = new Date(itemData?.createdAt);
    return Number.isNaN(createdAt.getTime())
        ? null
        : getBusinessDateTimeParts(ceilToMinute(createdAt));
};

const formatTimeParts = ({ hour, minute }) => {
    const period = hour >= 12 ? 'PM' : 'AM';
    const displayHour = hour % 12 || 12;
    return `${String(displayHour).padStart(2, '0')}:${String(minute).padStart(2, '0')} ${period}`;
};

export const getAutomaticPeriodForHour = (hour, currentPeriod) => {
    const numericHour = Number(hour);
    if (numericHour === 8) return 'AM';
    if (numericHour === 12 || (numericHour >= 1 && numericHour <= 5)) return 'PM';
    return currentPeriod;
};

export const getActionMinimumDate = (actionType, itemData) => {
    if (actionType === 'disburse') {
        const enrollmentDate = parseDateParts(itemData?.enrollment?.date);
        const approvalDate = parseDateParts(itemData?.approval?.date);
        if (!enrollmentDate) return '';
        return formatDateParts(approvalDate && dateKey(approvalDate) > dateKey(enrollmentDate)
            ? approvalDate
            : enrollmentDate);
    }

    let parts = null;
    if (actionType === 'approve') {
        parts = getRequestDateTime(itemData);
    } else if (actionType === 'enrole') {
        parts = parseDateParts(itemData?.approval?.date);
    }
    return parts ? formatDateParts(parts) : '';
};

export const getActionMinimumTime = (actionType, selectedDate, itemData) => {
    const selected = parseDateParts(selectedDate);
    if (!selected) return '';

    if (actionType === 'approve') {
        const requestParts = getRequestDateTime(itemData);
        if (!requestParts) return '';
        if (dateKey(selected) !== dateKey(requestParts)) return '';
        return formatTimeParts(requestParts);
    }

    if (actionType === 'disburse') {
        const approvalDate = parseDateParts(itemData?.approval?.date);
        const approvalTime = parseTimeParts(itemData?.approval?.time);
        if (!approvalDate || dateKey(selected) !== dateKey(approvalDate) || !approvalTime) return '';
        return formatTimeParts(approvalTime);
    }

    return '';
};

export const getActionDefaultTime = (actionType, selectedDate, itemData) => {
    const nowTime = formatTimeParts(getBusinessDateTimeParts(new Date()));
    const minimumTime = getActionMinimumTime(actionType, selectedDate, itemData);
    const nowParts = parseTimeParts(nowTime);
    const minimumParts = parseTimeParts(minimumTime);
    if (!minimumParts) return nowTime;
    return nowParts.hour * 60 + nowParts.minute < minimumParts.hour * 60 + minimumParts.minute
        ? minimumTime
        : nowTime;
};

export const isTimeBefore = (time, minimumTime) => {
    const timeParts = parseTimeParts(time);
    const minimumParts = parseTimeParts(minimumTime);
    return Boolean(timeParts && minimumParts
        && timeParts.hour * 60 + timeParts.minute < minimumParts.hour * 60 + minimumParts.minute);
};

export const getActionDefaultDate = (actionType, itemData) => {
    const today = getBusinessDateTimeParts(new Date());
    const minimum = parseDateParts(getActionMinimumDate(actionType, itemData));
    if (!minimum || dateKey(today) >= dateKey(minimum)) return formatDateParts(today);
    return formatDateParts(minimum);
};

export const validateActionDateTime = ({ actionType, date, time, itemData }) => {
    const selectedDate = parseDateParts(date);
    if (!selectedDate) return 'សូមជ្រើសរើសកាលបរិច្ឆេទត្រឹមត្រូវ (Date)';

    if (actionType === 'approve') {
        const selectedTime = parseTimeParts(time);
        const requestDateTime = getRequestDateTime(itemData);
        if (!requestDateTime || !selectedTime) {
            return 'មិនអាចពិនិត្យពេលវេលាស្នើសុំបានទេ សូមផ្ទុកទិន្នន័យឡើងវិញ';
        }
        const selectedDateTime = { ...selectedDate, ...selectedTime };
        if (dateTimeKey(selectedDateTime) < dateTimeKey(requestDateTime)) {
            return 'ថ្ងៃ និងម៉ោង Approve មិនអាចមុនពេលវេលាស្នើសុំបានទេ';
        }
    }

    if (actionType === 'enrole') {
        const approvalDate = parseDateParts(itemData?.approval?.date);
        if (!approvalDate) return 'មិនអាចរកឃើញថ្ងៃ Approve សម្រាប់ផ្ទៀងផ្ទាត់ទេ';
        if (dateKey(selectedDate) < dateKey(approvalDate)) {
            return 'ថ្ងៃ Enrole មិនអាចមុនថ្ងៃ Approve បានទេ';
        }
    }

    if (actionType === 'disburse') {
        const enrollmentDate = parseDateParts(itemData?.enrollment?.date);
        const approvalDate = parseDateParts(itemData?.approval?.date);
        const approvalTime = parseTimeParts(itemData?.approval?.time || '12:00 AM');
        const selectedTime = parseTimeParts(time);
        if (!enrollmentDate) return 'មិនអាចរកឃើញថ្ងៃ Enrole សម្រាប់ផ្ទៀងផ្ទាត់ទេ';
        if (!approvalDate || !approvalTime || !selectedTime) {
            return 'មិនអាចពិនិត្យថ្ងៃ និងម៉ោង Approve បានទេ សូមផ្ទុកទិន្នន័យឡើងវិញ';
        }
        if (dateKey(selectedDate) < dateKey(enrollmentDate)) {
            return 'ថ្ងៃ Payment Accounting មិនអាចមុនថ្ងៃ Enrole បានទេ';
        }
        if (dateTimeKey({ ...selectedDate, ...selectedTime }) < dateTimeKey({ ...approvalDate, ...approvalTime })) {
            return 'ថ្ងៃ និងម៉ោង Payment Accounting មិនអាចមុនថ្ងៃ និងម៉ោង Approve បានទេ';
        }
    }

    return '';
};
