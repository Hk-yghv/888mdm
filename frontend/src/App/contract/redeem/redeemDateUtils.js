export function getCambodiaDate(value = new Date()) {
    const parts = new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Asia/Phnom_Penh',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
    }).formatToParts(value);
    const values = Object.fromEntries(parts.map(({ type, value: part }) => [type, part]));
    return `${values.year}-${values.month}-${values.day}`;
}

function getPaymentTimestamp(dateValue, timeValue) {
    const dateMatch = typeof dateValue === 'string'
        ? dateValue.match(/^(\d{4})-(\d{2})-(\d{2})$/)
        : null;
    const timeMatch = String(timeValue || '').trim().match(/^(\d{1,2}):(\d{2})(?:\s*(AM|PM))?$/i);
    if (dateMatch && timeMatch) {
        const [, year, month, day] = dateMatch;
        let hour = Number(timeMatch[1]);
        const minute = Number(timeMatch[2]);
        const meridiem = timeMatch[3]?.toUpperCase();
        if (meridiem) hour = (hour % 12) + (meridiem === 'PM' ? 12 : 0);
        if (hour < 24 && minute < 60) {
            return new Date(Number(year), Number(month) - 1, Number(day), hour, minute).getTime();
        }
    }

    const timestamp = new Date(dateValue).getTime();
    return Number.isNaN(timestamp) ? 0 : timestamp;
}

export function getRedeemDate(contract) {
    const paidOffPayment = (Array.isArray(contract.paymentSchedule?.rows)
        ? contract.paymentSchedule.rows
        : [])
        .flatMap((row) => (Array.isArray(row.payments) ? row.payments : []))
        .filter((payment) => (
            (payment.kind === 'payoff' || payment.status === 'Paid off')
            && ['Paid', 'Paid off'].includes(payment.status)
        ))
        .sort((left, right) => (
            getPaymentTimestamp(
                right.checkedDate || right.checkedAt || right.date || right.recordedAt,
                right.checkedDate ? right.checkedTime : right.time,
            ) - getPaymentTimestamp(
                left.checkedDate || left.checkedAt || left.date || left.recordedAt,
                left.checkedDate ? left.checkedTime : left.time,
            )
        ))[0];

    const date = paidOffPayment?.checkedDate
        || paidOffPayment?.checkedAt
        || paidOffPayment?.date
        || paidOffPayment?.recordedAt
        || contract.redemption?.redeemedAt
        || contract.redemption?.requestedAt
        || contract.redeemedAt
        || null;
    if (!date) return null;

    return {
        date,
        time: paidOffPayment?.checkedDate
            ? paidOffPayment.checkedTime || ''
            : paidOffPayment?.checkedAt
                ? ''
                : paidOffPayment?.time || '',
    };
}

export function getPaidPaymentComment(contract) {
    const paidPayments = (Array.isArray(contract.paymentSchedule?.rows)
        ? contract.paymentSchedule.rows
        : [])
        .flatMap((row) => (Array.isArray(row.payments) ? row.payments : []))
        .filter((payment) => (
            ['Paid', 'Paid off'].includes(payment.status)
            && typeof payment.comment === 'string'
            && payment.comment.trim()
        ))
        .sort((left, right) => (
            getPaymentTimestamp(
                right.checkedDate || right.checkedAt || right.date || right.recordedAt,
                right.checkedDate ? right.checkedTime : right.time,
            ) - getPaymentTimestamp(
                left.checkedDate || left.checkedAt || left.date || left.recordedAt,
                left.checkedDate ? left.checkedTime : left.time,
            )
        ));

    return paidPayments.find((payment) => (
        payment.kind === 'payoff' || payment.status === 'Paid off'
    ))?.comment || paidPayments[0]?.comment || '';
}
