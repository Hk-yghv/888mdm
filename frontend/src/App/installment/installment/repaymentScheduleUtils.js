export const getDateDayNumber = (value) => {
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
