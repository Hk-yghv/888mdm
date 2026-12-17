export function sumDailyReportEntries(entries, groups) {
    const fields = groups.flatMap(({ countKey, amountKey }) => (
        amountKey ? [countKey, amountKey] : [countKey]
    ));
    const amountFields = new Set(groups.map(({ amountKey }) => amountKey).filter(Boolean));
    const totals = Object.fromEntries(fields.map((field) => [field, 0]));

    (Array.isArray(entries) ? entries : []).forEach((entry) => {
        fields.forEach((field) => {
            const value = Number(entry?.[field]);
            if (Number.isFinite(value)) totals[field] += value;
        });
    });

    amountFields.forEach((field) => {
        totals[field] = Math.round((totals[field] + Number.EPSILON) * 100) / 100;
    });

    return totals;
}

export function getDailyReportCombinedAmount(type, totals) {
    if (type === 'stock') return totals.newAmount + totals.renewalAmount;
    if (type === 'redeem') return totals.payoffPrincipalAmount + totals.principalPaymentAmount;
    return 0;
}
