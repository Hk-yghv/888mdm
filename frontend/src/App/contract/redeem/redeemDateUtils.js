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
            new Date(right.date || right.recordedAt || 0) - new Date(left.date || left.recordedAt || 0)
        ))[0];

    return paidOffPayment?.date
        || paidOffPayment?.checkedDate
        || paidOffPayment?.checkedAt
        || paidOffPayment?.recordedAt
        || contract.redemption?.redeemedAt
        || contract.redemption?.requestedAt
        || contract.redeemedAt
        || null;
}
