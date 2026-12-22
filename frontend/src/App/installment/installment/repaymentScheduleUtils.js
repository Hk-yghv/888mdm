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

export const getOtherChargesTotal = (row) => {
    const total = (Array.isArray(row?.otherCharges) ? row.otherCharges : [])
        .reduce((sum, charge) => sum + (Number(charge.amount) || 0), 0);
    return Math.round((total + Number.EPSILON) * 100) / 100;
};

export const isNonComplianceCharge = (charge) => (
    charge?.category === 'nonCompliance'
    || String(charge?.reason || '').trim().toLowerCase() === 'non-compliance'
);

export const getSystemFeeTotal = (row) => {
    const total = (Array.isArray(row?.otherCharges) ? row.otherCharges : [])
        .filter((charge) => !isNonComplianceCharge(charge))
        .reduce((sum, charge) => sum + (Number(charge.amount) || 0), 0);
    return Math.round((total + Number.EPSILON) * 100) / 100;
};

export const getNonComplianceTotal = (row) => {
    const total = (Array.isArray(row?.otherCharges) ? row.otherCharges : [])
        .filter(isNonComplianceCharge)
        .reduce((sum, charge) => sum + (Number(charge.amount) || 0), 0);
    return Math.round((total + Number.EPSILON) * 100) / 100;
};

export const hasPaidScheduleMoreCharges = (schedule) => {
    const chargedRows = (Array.isArray(schedule?.rows) ? schedule.rows : [])
        .filter((row) => getOtherChargesTotal(row) > 0);
    return chargedRows.length > 0 && chargedRows.every((row) => (
        (Number(row.otherPaid) || 0) + 0.005 >= getOtherChargesTotal(row)
    ));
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
    const paidPenaltyDetails = paidPayments.map((payment) => {
        const paidDay = getDateDayNumber(payment.date) ?? recordedPaidDay;
        const lateDaysAtPayment = Math.max(0, (paidDay === null ? lateDays : paidDay - dueDay));
        const recordedDays = Number(payment.penaltyDays);
        const hasRecordedDays = payment.penaltyDays !== undefined
            && payment.penaltyDays !== null
            && payment.penaltyDays !== ''
            && Number.isFinite(recordedDays);
        const penaltyDaysForPayment = hasRecordedDays
            ? Math.max(0, recordedDays)
            : Math.max(0, lateDaysAtPayment - waivedDays);
        const recordedAmount = Number(payment.penaltyAmount);
        const hasRecordedAmount = payment.penaltyAmount !== undefined
            && payment.penaltyAmount !== null
            && payment.penaltyAmount !== ''
            && Number.isFinite(recordedAmount);
        const penaltyForPayment = hasRecordedAmount
            ? Math.max(0, recordedAmount)
            : Math.round((penaltyDaysForPayment * dailyPenaltyAmount + Number.EPSILON) * 100) / 100;
        return { penaltyDays: penaltyDaysForPayment, penalty: penaltyForPayment };
    });
    const penaltyDays = paidPenaltyDetails.length
        ? paidPenaltyDetails.reduce((total, details) => total + details.penaltyDays, 0)
        : Math.max(Number(row.penaltyDays) || 0, lateDays - waivedDays);
    const penalty = paidPenaltyDetails.length
        ? paidPenaltyDetails.reduce((total, details) => total + details.penalty, 0)
        : Number(row.penalty) || (
            Math.round((penaltyDays * dailyPenaltyAmount + Number.EPSILON) * 100) / 100
        );

    return { lateDays, penaltyDays, penalty };
};

export const getAutoWaive = (payment, dailyPenaltyAmount, dueDate) => {
    if (!['Paid', 'Paid off'].includes(payment?.status)) return null;
    const paidDay = getDateDayNumber(payment.date);
    const checkedDay = getDateDayNumber(payment.checkedDate || payment.checkedAt);
    if (paidDay === null || checkedDay === null) return null;
    const dueDay = getDateDayNumber(dueDate);
    const waiveFromDay = dueDay === null ? paidDay : Math.max(paidDay, dueDay);
    const days = Math.max(0, checkedDay - waiveFromDay);
    return {
        days,
        amount: Math.round((days * dailyPenaltyAmount + Number.EPSILON) * 100) / 100,
    };
};
