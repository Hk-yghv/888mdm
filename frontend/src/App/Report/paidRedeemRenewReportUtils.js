import { getLocalDateKey } from './activatedReportUtils.js';
import { getAutoWaive } from '../installment/installment/repaymentScheduleUtils.js';
import { getReceiptAmounts } from '../installment/Recipt/utils/receiptDetails.js';

const roundMoney = (value) => Math.round((value + Number.EPSILON) * 100) / 100;

function isPayoffPayment(payment) {
    return payment.kind === 'payoff' || payment.status === 'Paid off';
}

function getPaymentRows(contract) {
    const scheduleRows = Array.isArray(contract.paymentSchedule?.rows)
        ? contract.paymentSchedule.rows
        : [];
    return scheduleRows.flatMap((row, index) => (
        (Array.isArray(row.payments) ? row.payments : [])
            .filter((payment) => (
                ['Paid', 'Paid off'].includes(payment.status)
                && payment.kind !== 'penalty'
                && !/^non-compliance(?:-|$)/i.test(String(payment.paymentType || ''))
            ))
            .map((payment) => ({
                row,
                payment,
                installment: Number(row.month || index + 1),
                isPayoff: isPayoffPayment(payment),
            }))
    ));
}

function getPaymentDate(contract, payment, isPayoff) {
    const dateValue = isPayoff
        ? payment.checkedDate
            || payment.date
            || payment.recordedAt
            || contract.redemption?.redeemedAt
        : payment.date
            || payment.checkedDate
            || payment.recordedAt;
    return getLocalDateKey(dateValue);
}

function getLastScheduleDueDate(contract) {
    const schedule = contract?.paymentSchedule;
    const rows = Array.isArray(schedule?.rows) ? schedule.rows : [];
    const lastRow = rows[rows.length - 1];
    return getLocalDateKey(schedule?.lastDueDate || lastRow?.dueDate || '');
}

function getPaymentAmounts(contract, row, payment, dailyPenaltyAmount, isPayoff) {
    const receiptAmounts = getReceiptAmounts({ contract, row, payment });
    const scheduledPrincipal = Number(row.principal) || 0;
    const scheduledInterest = Number(row.interest) || 0;
    const scheduledBase = scheduledPrincipal + scheduledInterest;
    const paymentPenalty = Number(receiptAmounts.penalty ?? payment.penaltyAmount);
    const paymentAmount = Number(payment.paymentAmount) || 0;
    const systemFee = Number(receiptAmounts.systemFee) || 0;
    const allocatedBase = Math.min(
        scheduledBase,
        Math.max(0, paymentAmount - (Number.isFinite(paymentPenalty) ? paymentPenalty : 0) - systemFee),
    );
    const baseRatio = scheduledBase > 0 ? allocatedBase / scheduledBase : 0;
    const principal = isPayoff
        ? Number(receiptAmounts.principal) || 0
        : scheduledPrincipal * baseRatio;
    const interest = isPayoff
        ? Number(receiptAmounts.interest) || 0
        : scheduledInterest * baseRatio;
    const penalty = isPayoff
        ? Number(receiptAmounts.penalty) || 0
        : Number.isFinite(paymentPenalty)
            ? paymentPenalty
            : Math.max(0, paymentAmount - allocatedBase - systemFee);
    const waived = getAutoWaive(payment, dailyPenaltyAmount, row.dueDate)?.amount || 0;
    return {
        principal: roundMoney(principal),
        interest: roundMoney(interest),
        systemFee: roundMoney(systemFee),
        penalty: roundMoney(penalty),
        waived: roundMoney(waived),
    };
}

function getPaymentMethodLabel(value) {
    const method = String(value || '').trim();
    if (!method) return '—';
    const normalized = method.toLowerCase();
    return normalized.includes('cash') || method.includes('សាច់ប្រាក់') ? 'Cash' : 'Bank';
}

function getRedeemType(contract) {
    const type = String(contract.redemption?.type || contract.redemption?.status || '').toLowerCase();
    if (type === 'renew') return 'បង់ផ្តាច់';
    if (type === 'redeem') return 'លោះ';
    return '—';
}

export function getPaidRedeemRenewRows(contracts) {
    return contracts.flatMap((contract) => {
        const data = contract.data || {};
        const dailyPenaltyAmount = Number(contract.dailyPenaltyAmount ?? 1);
        const safeDailyPenaltyAmount = Number.isFinite(dailyPenaltyAmount) && dailyPenaltyAmount >= 0
            ? dailyPenaltyAmount
            : 1;
        const hasFinalizedSchedule = contract.paymentSchedule?.finalizedAt
            && Array.isArray(contract.paymentSchedule?.rows);
        const paymentRows = hasFinalizedSchedule ? getPaymentRows(contract) : [];
        const lastScheduleDueDate = getLastScheduleDueDate(contract);
        const reportRows = paymentRows
            .map(({ row, payment, installment, isPayoff }) => {
                const paymentDate = getPaymentDate(contract, payment, isPayoff);
                const amounts = getPaymentAmounts(contract, row, payment, safeDailyPenaltyAmount, isPayoff);
                return {
                    id: `${contract._id}-${payment.paymentId || payment.orReceipt || `${installment}-${paymentDate}`}`,
                    contract,
                    customerName: String(data.nameEn || data.nameKh || '').trim() || '—',
                    paymentDate,
                    redeemDate: isPayoff ? paymentDate : (lastScheduleDueDate || paymentDate),
                    assetDescription: 'System Phone',
                    redeemType: isPayoff
                        ? getRedeemType(contract)
                        : 'បង់ដើម',
                    paymentMethod: getPaymentMethodLabel(
                        payment.paymentMethod || payment.payBy || payment.method
                        || payment.fromAccount || payment.toAccount,
                    ),
                    isPayoff,
                    installment,
                    ...amounts,
                };
            })
            .filter((reportRow) => reportRow.paymentDate);

        const isRenew = String(contract.redemption?.type || '').toLowerCase() === 'renew';
        if (isRenew && !paymentRows.some(({ isPayoff }) => isPayoff)) {
            const paymentDate = getLocalDateKey(
                contract.redemption?.requestedAt || contract.redemption?.redeemedAt,
            );
            if (paymentDate) {
                reportRows.push({
                    id: `${contract._id}-renew-marker`,
                    contract,
                    customerName: String(data.nameEn || data.nameKh || '').trim() || '—',
                    paymentDate,
                    redeemDate: paymentDate,
                    assetDescription: 'System Phone',
                    redeemType: getRedeemType(contract),
                    paymentMethod: '—',
                    isPayoff: true,
                    isInformational: true,
                    principal: null,
                    interest: null,
                    systemFee: null,
                    penalty: null,
                    waived: null,
                });
            }
        }

        return reportRows;
    }).sort((left, right) => (
        left.paymentDate.localeCompare(right.paymentDate)
        || String(left.contract.contractNumber || '').localeCompare(String(right.contract.contractNumber || ''))
        || left.installment - right.installment
    ));
}

export function filterPaidRedeemRenewRows(rows, { fromDate, toDate } = {}) {
    return rows.filter((row) => (
        (!fromDate || row.paymentDate >= fromDate)
        && (!toDate || row.paymentDate <= toDate)
    ));
}

export function summarizePaidRedeemRenewRows(rows) {
    return rows.reduce((summary, row) => {
        if (row.isInformational) return summary;
        const category = row.isPayoff ? 'payoff' : 'installment';
        summary[`${category}Count`] += 1;
        ['principal', 'interest', 'systemFee', 'penalty', 'waived'].forEach((key) => {
            summary[`${category}${key[0].toUpperCase()}${key.slice(1)}`] += Number(row[key]) || 0;
            summary[`total${key[0].toUpperCase()}${key.slice(1)}`] += Number(row[key]) || 0;
        });
        summary.totalCount += 1;
        return summary;
    }, {
        payoffCount: 0,
        payoffPrincipal: 0,
        payoffInterest: 0,
        payoffSystemFee: 0,
        payoffPenalty: 0,
        payoffWaived: 0,
        installmentCount: 0,
        installmentPrincipal: 0,
        installmentInterest: 0,
        installmentSystemFee: 0,
        installmentPenalty: 0,
        installmentWaived: 0,
        totalCount: 0,
        totalPrincipal: 0,
        totalInterest: 0,
        totalSystemFee: 0,
        totalPenalty: 0,
        totalWaived: 0,
    });
}
