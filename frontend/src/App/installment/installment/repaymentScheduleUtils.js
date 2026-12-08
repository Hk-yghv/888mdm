export const getDateDayNumber = (value) => {
    const match = String(value || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (!match) return null;
    const [, year, month, day] = match.map(Number);
    const date = new Date(Date.UTC(year, month - 1, day));
    if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return null;
    return Math.floor(date.getTime() / 86400000);
};

export const getAutoWaive = (payment, dailyPenaltyAmount) => {
    if (!['Paid', 'Paid off'].includes(payment?.status)) return null;
    const paidDay = getDateDayNumber(payment.date);
    const checkedDay = getDateDayNumber(payment.checkedDate || payment.checkedAt);
    if (paidDay === null || checkedDay === null) return null;
    const days = Math.max(0, checkedDay - paidDay);
    return {
        days,
        amount: Math.round((days * dailyPenaltyAmount + Number.EPSILON) * 100) / 100,
    };
};
