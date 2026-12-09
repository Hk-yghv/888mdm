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

export const getPaidLateDetails = (row, dailyPenaltyAmount) => {
    const dueDay = getDateDayNumber(row.dueDate);
    if (dueDay === null) return { lateDays: 0, penaltyDays: 0, penalty: 0 };

    const waivedDays = Number(row.penaltyWaivedDays) || 0;
    const paidPayments = (Array.isArray(row.payments) ? row.payments : []).filter((payment) => (
        ['Paid', 'Paid off'].includes(payment.status)
        && payment.kind !== 'penalty'
        && payment.kind !== 'payoff'
    ));
    const paidDays = paidPayments
        .map((payment) => getDateDayNumber(payment.date))
        .filter((day) => day !== null);
    const recordedPaidDay = getDateDayNumber(row.paidDate);
    if (recordedPaidDay !== null) paidDays.push(recordedPaidDay);

    const lateDays = Math.max(0, ...paidDays.map((day) => day - dueDay));
    const penaltyDays = paidPayments.reduce((total, payment) => {
        const recordedDays = Number(payment.penaltyDays);
        if (Number.isFinite(recordedDays) && recordedDays > 0) return total + recordedDays;
        const paidDay = getDateDayNumber(payment.date) ?? recordedPaidDay;
        return total + Math.max(0, (paidDay === null ? lateDays : paidDay - dueDay) - waivedDays);
    }, 0) || Math.max(Number(row.penaltyDays) || 0, lateDays - waivedDays);
    const recordedPenalty = paidPayments.reduce((total, payment) => {
        const amount = Number(payment.penaltyAmount);
        return Number.isFinite(amount) && amount > 0 ? total + amount : total;
    }, 0);
    const penalty = recordedPenalty || Number(row.penalty) || (
        Math.round((penaltyDays * dailyPenaltyAmount + Number.EPSILON) * 100) / 100
    );

    return { lateDays, penaltyDays, penalty };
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
