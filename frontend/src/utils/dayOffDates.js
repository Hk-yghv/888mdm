export function addDaysToIsoDate(dateValue, dayCount) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dateValue) || !Number.isSafeInteger(dayCount) || dayCount < 1) {
        return '';
    }
    const date = new Date(`${dateValue}T00:00:00.000Z`);
    if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== dateValue) {
        return '';
    }
    date.setUTCDate(date.getUTCDate() + dayCount - 1);
    if (Number.isNaN(date.getTime()) || date.getUTCFullYear() > 9999) return '';
    return date.toISOString().slice(0, 10);
}

export function formatIsoDate(dateValue) {
    if (!dateValue || !/^\d{4}-\d{2}-\d{2}$/.test(dateValue)) return '—';
    const [year, month, day] = dateValue.split('-');
    return `${day}-${month}-${year}`;
}

export function getLocalIsoDate(date = new Date()) {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
}

export function isDayOffLocked(fromDate, today) {
    return Boolean(fromDate && today && fromDate <= today);
}

export function formatCreatedAt(value) {
    const date = value ? new Date(value) : null;
    if (!date || Number.isNaN(date.getTime())) return '—';
    return new Intl.DateTimeFormat('en-GB', {
        dateStyle: 'medium',
        timeStyle: 'short',
        timeZone: 'Asia/Phnom_Penh',
    }).format(date);
}
