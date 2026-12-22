import formatContractNumber from '../../../contract/utils/formatContractNumber.js';

function isPayoffPayment(payment) {
    return payment.kind === 'payoff'
        || payment.status === 'Paid off'
        || (Array.isArray(payment.allocations) && payment.allocations.length > 0);
}

function getOtherChargeTotals(row) {
    return (Array.isArray(row?.otherCharges) ? row.otherCharges : []).reduce((totals, charge) => {
        const chargeAmount = Math.max(0, Number(charge.amount) || 0);
        const isNonCompliance = charge.category === 'nonCompliance'
            || String(charge.reason || '').trim().toLowerCase() === 'non-compliance';
        if (isNonCompliance) totals.nonCompliance += chargeAmount;
        else totals.systemFee += chargeAmount;
        return totals;
    }, { systemFee: 0, nonCompliance: 0 });
}

function getRemainingNonCompliance(row, otherPaidBeforePayment) {
    const chargeTotals = getOtherChargeTotals(row);
    const paidBeyondSystemFee = Math.max(0, otherPaidBeforePayment - chargeTotals.systemFee);
    return Math.max(0, chargeTotals.nonCompliance - paidBeyondSystemFee);
}

function getPayoffAmounts(contract, payment) {
    const rows = contract?.paymentSchedule?.rows;
    if (!Array.isArray(rows) || !Array.isArray(payment.allocations) || !payment.allocations.length) return null;

    const allocatedRows = payment.allocations.map((allocation) => {
        const rowIndex = rows.findIndex((scheduleRow, index) => (
            Number(scheduleRow.month || index + 1) === Number(allocation.month)
        ));
        return rowIndex < 0 ? null : { row: rows[rowIndex], allocation };
    }).filter(Boolean);
    if (!allocatedRows.length) return null;

    return allocatedRows.reduce((totals, { row, allocation }) => {
        const principal = Number(row.principal) || 0;
        const interest = Number(row.interest) || 0;
        const scheduledBase = principal + interest;
        const customerPaid = Number(row.customerPaid) || 0;
        const allocatedAmount = Number(allocation.amount) || 0;
        const allocatedOther = Number(allocation.otherAmount) || 0;
        const otherPaid = Number(row.otherPaid) || 0;
        const customerPaidBeforePayoff = payment.status === 'Paid' || payment.status === 'Paid off'
            ? Math.max(0, customerPaid - allocatedAmount)
            : customerPaid;
        const otherPaidBeforePayoff = payment.status === 'Paid' || payment.status === 'Paid off'
            ? Math.max(0, otherPaid - allocatedOther)
            : otherPaid;
        const outstandingBase = Math.max(0, scheduledBase - Math.max(0, customerPaidBeforePayoff - otherPaidBeforePayoff));
        const amountForSchedule = Math.max(0, allocatedAmount - allocatedOther);
        const allocatedBase = Math.min(outstandingBase, amountForSchedule);
        const baseRatio = scheduledBase > 0 ? allocatedBase / scheduledBase : 0;
        const allocatedPrincipal = principal * baseRatio;
        const allocatedInterest = interest * baseRatio;
        const chargeTotals = getOtherChargeTotals(row);
        const remainingNonCompliance = Math.max(
            0,
            chargeTotals.nonCompliance - Math.max(0, otherPaidBeforePayoff - chargeTotals.systemFee),
        );
        const allocatedNonCompliance = allocation.nonComplianceAmount == null
            ? Math.min(allocatedOther, remainingNonCompliance)
            : Math.min(allocatedOther, Math.max(0, Number(allocation.nonComplianceAmount) || 0));

        totals.principal += allocatedPrincipal;
        totals.interest += allocatedInterest;
        totals.principalByMonth.push(allocatedPrincipal);
        totals.interestByMonth.push(allocatedInterest);
        totals.penalty += Math.max(0, amountForSchedule - allocatedBase);
        totals.systemFee += Math.max(0, allocatedOther - allocatedNonCompliance);
        totals.nonCompliance += allocatedNonCompliance;
        return totals;
    }, {
        principal: 0,
        interest: 0,
        penalty: 0,
        systemFee: 0,
        nonCompliance: 0,
        principalByMonth: [],
        interestByMonth: [],
    });
}

function getReceiptAmountDetails(receipt, payoffAmounts) {
    const { row = {}, payment = {} } = receipt || {};
    const isNonCompliance = payment.kind === 'penalty'
        || /^non-compliance(?:-|$)/i.test(String(payment.paymentType || ''));
    const isSystemFee = ['other', 'system_fee', 'systemFee'].includes(payment.kind);
    const principal = isNonCompliance || isSystemFee ? 0 : (payoffAmounts?.principal ?? (Number(row.principal) || 0));
    const interest = isNonCompliance || isSystemFee ? 0 : (payoffAmounts?.interest ?? (Number(row.interest) || 0));
    const reportedOtherAmount = payment.otherAmount ?? payment.systemFeeAmount ?? payment.other;
    const totalOtherAmount = isSystemFee
        ? Number(payment.systemFeeAmount ?? payment.otherAmount ?? payment.paymentAmount) || 0
        : reportedOtherAmount != null
            ? Math.max(0, Number(reportedOtherAmount) || 0)
            : (payoffAmounts?.systemFee || 0) + (payoffAmounts?.nonCompliance || 0);
    const paidOtherBeforePayment = payment.status === 'Paid' || payment.status === 'Paid off'
        ? Math.max(0, (Number(row.otherPaid) || 0) - totalOtherAmount)
        : Number(row.otherPaid) || 0;
    const explicitNonComplianceAmount = payment.nonComplianceAmount;
    const nonCompliance = isNonCompliance
        ? Number(explicitNonComplianceAmount ?? payment.penaltyAmount ?? payment.paymentAmount) || 0
        : explicitNonComplianceAmount != null
            ? Math.min(totalOtherAmount, Math.max(0, Number(explicitNonComplianceAmount) || 0))
            : payoffAmounts
                ? Math.min(totalOtherAmount, payoffAmounts.nonCompliance)
                : Math.min(totalOtherAmount, getRemainingNonCompliance(row, paidOtherBeforePayment));
    const latePenalty = isNonCompliance || isSystemFee
        ? 0
        : Number(payment.penaltyAmount) || payoffAmounts?.penalty || 0;
    const penalty = latePenalty + nonCompliance;
    const systemFee = Math.max(0, totalOtherAmount - (isSystemFee ? 0 : nonCompliance));
    const other = Number(payment.otherMiscAmount ?? payment.miscellaneousAmount) || 0;
    return {
        amounts: { principal, interest, penalty, systemFee, other, total: Number(payment.paymentAmount) || 0 },
        penaltyBreakdown: nonCompliance > 0 ? [latePenalty, nonCompliance] : null,
        penaltyReason: nonCompliance > 0 && latePenalty > 0
            ? 'Late payment penalty + Non-Compliance'
            : nonCompliance > 0
                ? 'Non-Compliance'
                : latePenalty > 0 ? 'Late payment penalty' : '',
    };
}

export function getReceiptAmounts(receipt) {
    const { contract = {}, payment = {} } = receipt || {};
    const payoffAmounts = isPayoffPayment(payment) ? getPayoffAmounts(contract, payment) : null;
    return getReceiptAmountDetails(receipt, payoffAmounts).amounts;
}

export function getReceiptDetails(receipt) {
    const { contract = {}, payment = {} } = receipt || {};
    const data = contract.data || {};
    const payoffAmounts = isPayoffPayment(payment) ? getPayoffAmounts(contract, payment) : null;
    const { amounts, penaltyBreakdown, penaltyReason } = getReceiptAmountDetails(receipt, payoffAmounts);
    const savedMethod = payment.paymentMethod || payment.payBy || payment.method || '';
    const accountMethod = payment.fromAccount || payment.toAccount || '';
    const paymentMethod = String(savedMethod || accountMethod).trim();
    const methodKey = paymentMethod.toLowerCase().replace(/[\s_-]/g, '');
    const comment = typeof payment.comment === 'string' ? payment.comment.trim() : '';
    const isNonCompliance = payment.kind === 'penalty'
        || /^non-compliance(?:-|$)/i.test(String(payment.paymentType || ''));
    const isErasedPhone = /\berase phone\b/i.test(comment);
    const isPaidOff = payment.status === 'Paid off'
        || (payment.status === 'Paid' && isPayoffPayment(payment));
    const systemFeeReason = (typeof payment.systemFeeReason === 'string' && payment.systemFeeReason.trim())
        || (amounts.systemFee > 0 && typeof payment.otherReason === 'string' ? payment.otherReason.trim() : '');

    return {
        amounts,
        amountBreakdown: payoffAmounts ? {
            principal: payoffAmounts.principalByMonth,
            interest: payoffAmounts.interestByMonth,
        } : null,
        customerName: data.nameKh || data.nameEn || '—',
        contractNumber: formatContractNumber(contract.contractNumber),
        product: data.product || '—',
        receiptNumber: payment.orReceipt || '—',
        date: payment.date || payment.recordedAt,
        time: payment.time,
        paymentMethod,
        isCash: methodKey.includes('cash') || methodKey.includes('សាច់ប្រាក់'),
        isTT: methodKey === 'tt' || methodKey === 'transfer',
        isBank: Boolean(paymentMethod)
            && !methodKey.includes('cash')
            && !methodKey.includes('សាច់ប្រាក់')
            && methodKey !== 'tt'
            && methodKey !== 'transfer',
        penaltyBreakdown,
        penaltyReason: penaltyReason || (isNonCompliance ? 'Non-Compliance' : ''),
        isErasedPhone,
        systemFeeReason,
        otherReason: (typeof payment.otherReason === 'string' && payment.otherReason.trim())
            || (comment && !isErasedPhone ? comment : ''),
        isPaid: payment.status === 'Paid' && payment.kind !== 'payoff'
            && payment.kind !== 'other'
            && payment.kind !== 'penalty' && !isNonCompliance,
        isPaidOff,
    };
}
