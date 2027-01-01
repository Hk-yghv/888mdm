import { getRenewedContractIds, isRenewalMarkedContract } from './contractRenewalUtils.js';
import {
    getNonComplianceTotal,
    getOtherChargesTotal,
    getSystemFeeTotal,
} from '../App/installment/installment/repaymentScheduleUtils.js';

const DAY_MS = 86400000;

export function getCambodiaDate(value = new Date()) {
    const parts = new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Asia/Phnom_Penh',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit'
    }).formatToParts(value);
    const values = Object.fromEntries(parts.map(({ type, value: part }) => [type, part]));
    return `${values.year}-${values.month}-${values.day}`;
}

export function getDateOnly(value) {
    if (value instanceof Date && Number.isFinite(value.getTime())) return getCambodiaDate(value);
    if (typeof value !== 'string' || !value.trim()) return '';
    const text = value.trim();
    const isoMatch = text.match(/^(\d{4})-(\d{2})-(\d{2})(?:\s|$)/);
    if (isoMatch) return `${isoMatch[1]}-${isoMatch[2]}-${isoMatch[3]}`;
    const dayFirstMatch = text.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})(?:\s|$)/);
    if (dayFirstMatch) {
        const [, dayText, monthText, yearText] = dayFirstMatch;
        const day = Number(dayText);
        const month = Number(monthText);
        const year = Number(yearText);
        const utc = new Date(Date.UTC(year, month - 1, day));
        if (utc.getUTCFullYear() === year && utc.getUTCMonth() === month - 1 && utc.getUTCDate() === day) {
            return `${yearText}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
        }
        return '';
    }
    const parsed = new Date(text);
    return Number.isFinite(parsed.getTime()) ? getCambodiaDate(parsed) : '';
}

function dateNumber(value) {
    const date = getDateOnly(value);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;
    const [year, month, day] = date.split('-').map(Number);
    const utc = new Date(Date.UTC(year, month - 1, day));
    if (utc.getUTCFullYear() !== year || utc.getUTCMonth() !== month - 1 || utc.getUTCDate() !== day) return null;
    return Math.floor(utc.getTime() / DAY_MS);
}

export function addDays(date, amount) {
    const day = dateNumber(date);
    if (day === null) return '';
    return new Date((day + amount) * DAY_MS).toISOString().slice(0, 10);
}

export function isDateInRange(value, range) {
    if (range?.isAll) return true;
    const date = getDateOnly(value);
    return Boolean(date && range?.start && range?.end && date >= range.start && date <= range.end);
}

const amount = (value) => {
    const parsed = Number(typeof value === 'string' ? value.replace(/[$,\s]/g, '') : value);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
};

const roundMoney = (value) => Math.round((Number(value || 0) + Number.EPSILON) * 100) / 100;

export function getCollectionRatio(principalCollected, principalDisbursed) {
    const disbursed = amount(principalDisbursed);
    return disbursed > 0
        ? Math.min(100, Math.round((amount(principalCollected) / disbursed) * 100))
        : 0;
}

const DEVICE_MODEL_COLORS = ['#3b82f6', '#10b981', '#8b5cf6', '#f59e0b', '#ef4444', '#14b8a6', '#6366f1', '#ec4899'];

const normalizeIdentity = (value) => String(value || '').trim().toLocaleLowerCase().replace(/\s+/g, ' ');

function getCustomerKey(contract) {
    const data = contract.data || {};
    const idNumber = normalizeIdentity(data.idNumber).replace(/[\s-]/g, '');
    if (idNumber) return `identity:${idNumber}`;
    const phones = (Array.isArray(data.phones) ? data.phones : [data.phones])
        .map((item) => String(item || '').replace(/\D/g, ''))
        .filter(Boolean)
        .sort();
    if (phones.length) return `phone:${phones.join('|')}`;
    const customerId = normalizeIdentity(data.customerId);
    if (customerId) return `customer:${customerId}`;
    const name = normalizeIdentity(data.nameEn || data.nameKh);
    return name ? `name:${name}` : `contract:${contract._id || contract.id || ''}`;
}

const isConfirmedPayment = (payment) => payment?.status === 'Paid' || payment?.status === 'Paid off';

function getDeviceLostStatus(contract) {
    return ['LostMode', 'Lost Mode'].includes(contract?.data?.lostMode) ? 'Lost' : 'Unlost';
}

function getLatestContractCommentRecord(contract) {
    const comments = Array.isArray(contract?.comments) ? contract.comments : [];
    return comments
        .map((comment, index) => ({ comment, index }))
        .sort((left, right) => (
            (new Date(right.comment?.createdAt || 0).getTime() || 0)
            - (new Date(left.comment?.createdAt || 0).getTime() || 0)
            || left.index - right.index
        ))[0]?.comment || null;
}

function getLatestContractComment(contract) {
    const latest = getLatestContractCommentRecord(contract);
    return String(latest?.text || latest?.comment || contract?.data?.commentStatus || '').trim();
}

function getLatestContractContactVia(contract) {
    const latest = getLatestContractCommentRecord(contract);
    return String(latest?.contactVia || '').trim();
}

function getPaidNonComplianceCharge(row, otherPaid, otherAmount) {
    const systemFeeTotal = getSystemFeeTotal(row);
    const nonComplianceTotal = getNonComplianceTotal(row);
    const nonCompliancePaidBefore = Math.min(nonComplianceTotal, Math.max(0, otherPaid - systemFeeTotal));
    const nonCompliancePaidAfter = Math.min(
        nonComplianceTotal,
        Math.max(0, otherPaid + otherAmount - systemFeeTotal),
    );
    return Math.max(0, nonCompliancePaidAfter - nonCompliancePaidBefore);
}

function getOtherPaidBeforePayment(payment, row, otherAmount) {
    const payments = Array.isArray(row.payments) ? row.payments : [];
    const paymentIndex = payments.indexOf(payment);
    if (paymentIndex >= 0) {
        return payments.slice(0, paymentIndex)
            .filter(isConfirmedPayment)
            .reduce((total, priorPayment) => (
                total + amount(priorPayment.otherAmount ?? priorPayment.systemFeeAmount)
            ), 0);
    }
    return isConfirmedPayment(payment)
        ? Math.max(0, amount(row.otherPaid) - otherAmount)
        : amount(row.otherPaid);
}

function getPaymentNonComplianceAmount(payment, row, scheduleRows) {
    const isNonCompliancePayment = payment.kind === 'penalty'
        || /^non-compliance(?:-|$)/i.test(String(payment.paymentType || ''));
    if (isNonCompliancePayment) return amount(payment.paymentAmount);

    if (payment.kind === 'payoff' && Array.isArray(payment.allocations)) {
        return payment.allocations.reduce((total, allocation) => {
            const allocatedRow = scheduleRows.find((scheduleRow, index) => (
                Number(scheduleRow.month || index + 1) === Number(allocation.month)
            ));
            if (!allocatedRow) return total;
            const otherAmount = amount(allocation.otherAmount);
            const otherPaidBeforePayment = getOtherPaidBeforePayment(payment, allocatedRow, otherAmount);
            return total + getPaidNonComplianceCharge(allocatedRow, otherPaidBeforePayment, otherAmount);
        }, 0);
    }

    const otherAmount = amount(payment.otherAmount ?? payment.systemFeeAmount);
    const otherPaidBeforePayment = getOtherPaidBeforePayment(payment, row, otherAmount);
    return getPaidNonComplianceCharge(row, otherPaidBeforePayment, otherAmount);
}

function hasDisbursedRecord(contract) {
    if (!contract || contract.status === 'cancelled') return false;
    if (contract.paymentSchedule?.finalizedAt) return true;
    const disbursement = contract.disbursement;
    if (!disbursement) return false;
    return amount(disbursement.amount) > 0
        || Boolean(disbursement.dvReceipt)
        || contract.accountingStatus === 'Disbursed';
}

const ACTIVATED_CONTRACT_STATUSES = new Set([
    'activated',
    'pending_redeem',
    'pending_unenrole',
    'redeemed',
    'terminated',
    'killed',
]);

function hasBeenActivated(contract) {
    return ACTIVATED_CONTRACT_STATUSES.has(contract?.status);
}

function getDisbursementDate(contract) {
    return getDateOnly(
        contract?.disbursement?.date
        || contract?.disbursement?.recordedAt
        || contract?.paymentSchedule?.finalizedAt,
    );
}

function getDisbursementAmount(contract) {
    return amount(
        contract?.paymentSchedule?.totalPrincipal
        ?? contract?.paymentSchedule?.amount
        ?? contract?.disbursement?.amount
        ?? contract?.data?.pawnPrice,
    );
}

function getStatusEventDate(contract) {
    if (contract.status === 'activated') return getDisbursementDate(contract);
    return getDateOnly(
        contract.redemption?.redeemedAt
        || contract.redemption?.requestedAt
        || contract.createdAt,
    );
}

function getPaymentDate(payment) {
    return getDateOnly(
        payment.date || payment.paidDate || payment.checkedDate || payment.checkedAt || payment.recordedAt,
    );
}

function getContractClosureDate(contract) {
    if (['pending_redeem', 'pending_unenrole', 'redeemed'].includes(contract.status)) {
        return getDateOnly(contract.redemption?.redeemedAt || contract.redemption?.requestedAt);
    }
    if (contract.status === 'terminated') {
        return getDateOnly(contract.termination?.unenroledAt || contract.termination?.date);
    }
    if (contract.status === 'cancelled') {
        return getDateOnly(contract.cancellation?.date);
    }
    return '';
}

function isContractActiveOnDate(contract, date) {
    if (contract.status === 'activated') return true;
    const closureDate = getContractClosureDate(contract);
    return Boolean(closureDate && closureDate > date);
}

function getAllocationBreakdown(payment, allocation, scheduleRows) {
    const targetMonth = Number(allocation.month);
    const row = scheduleRows.find((scheduleRow, index) => (
        Number(scheduleRow.month || index + 1) === targetMonth
    ));
    if (!row) return { principal: 0, interest: 0, latePenalty: 0 };

    const principal = amount(row.principal);
    const interest = amount(row.interest);
    const baseDue = principal + interest;
    const allocatedAmount = amount(allocation.amount);
    const allocatedOther = amount(allocation.otherAmount);
    const customerPaid = amount(row.customerPaid);
    const payments = Array.isArray(row.payments) ? row.payments : [];
    const paymentIndex = payments.indexOf(payment);
    const priorPayments = paymentIndex >= 0 ? payments.slice(0, paymentIndex) : payments;
    const otherPaidBeforePayoff = getOtherPaidBeforePayment(payment, row, allocatedOther);
    const latePenaltyPaidBeforePayoff = priorPayments
        .filter((priorPayment) => isConfirmedPayment(priorPayment) && priorPayment.kind !== 'payoff')
        .reduce((total, priorPayment) => total + amount(priorPayment.penaltyAmount), 0);
    const paidBeforePayoff = ['Paid', 'Paid off'].includes(payment.status)
        ? Math.max(
            0,
            customerPaid - allocatedAmount - otherPaidBeforePayoff - latePenaltyPaidBeforePayoff,
        )
        : customerPaid;
    const outstandingBase = Math.max(0, baseDue - paidBeforePayoff);
    const amountForSchedule = Math.max(0, allocatedAmount - allocatedOther);
    const allocatedBase = Math.min(outstandingBase, amountForSchedule);
    const ratio = baseDue > 0 ? allocatedBase / baseDue : 0;
    return {
        principal: principal * ratio,
        interest: interest * ratio,
        latePenalty: Math.max(0, amountForSchedule - allocatedBase),
    };
}

function getPaymentBreakdown(payment, currentRow, scheduleRows) {
    const isNonCompliance = payment.kind === 'penalty'
        || /^non-compliance(?:-|$)/i.test(String(payment.paymentType || ''));
    const isOtherPayment = ['other', 'system_fee', 'systemFee'].includes(payment.kind);
    if (isNonCompliance || isOtherPayment) return { principal: 0, interest: 0, latePenalty: 0 };

    if (payment.kind === 'payoff' && Array.isArray(payment.allocations) && payment.allocations.length) {
        return payment.allocations.reduce((totals, allocation) => {
            const breakdown = getAllocationBreakdown(payment, allocation, scheduleRows);
            totals.principal += breakdown.principal;
            totals.interest += breakdown.interest;
            totals.latePenalty += breakdown.latePenalty;
            return totals;
        }, { principal: 0, interest: 0, latePenalty: 0 });
    }

    const principal = amount(currentRow.principal);
    const interest = amount(currentRow.interest);
    const baseDue = principal + interest;
    if (baseDue <= 0) return { principal: 0, interest: 0, latePenalty: 0 };

    const latePenalty = amount(payment.penaltyAmount);
    const otherAmount = amount(payment.otherAmount ?? payment.systemFeeAmount);
    const basePaid = Math.max(
        0,
        Math.min(amount(payment.paymentAmount) - latePenalty - otherAmount, baseDue),
    );
    const ratio = basePaid / baseDue;
    return {
        principal: principal * ratio,
        interest: interest * ratio,
        latePenalty,
    };
}

function getUniqueCount(contracts) {
    return new Set(contracts.map(getCustomerKey)).size;
}

export function buildDashboardMetrics(
    contracts,
    range,
    today = getCambodiaDate(),
    requestedChartGranularity = 'auto',
) {
    const allContracts = Array.isArray(contracts) ? contracts : [];
    const activatedContracts = allContracts.filter(hasBeenActivated);
    const currentActivatedContracts = allContracts.filter((contract) => contract.status === 'activated');
    const finalizedContracts = activatedContracts.filter((contract) => contract.paymentSchedule?.finalizedAt);
    const allDisbursedPool = activatedContracts.filter(hasDisbursedRecord);
    const todayDate = getDateOnly(today);
    const requestedSnapshotDate = range?.isAll ? todayDate : getDateOnly(range?.end);
    const snapshotDate = requestedSnapshotDate && requestedSnapshotDate < todayDate
        ? requestedSnapshotDate
        : todayDate;
    const snapshotDay = dateNumber(snapshotDate);
    const renewedContractIds = getRenewedContractIds(allDisbursedPool, () => true, {
        includeRenewalMarkedContracts: false,
    });
    const disbursedContracts = allDisbursedPool.filter((contract) => (
        isDateInRange(getDisbursementDate(contract), range)
    ));
    const dueRows = [];
    const paidPayments = [];
    const lateByContract = new Map();
    let principalCollectedAsOfSnapshot = 0;

    finalizedContracts.forEach((contract) => {
        const scheduleRows = Array.isArray(contract.paymentSchedule.rows)
            ? contract.paymentSchedule.rows
            : [];
        const dailyPenalty = amount(contract.dailyPenaltyAmount ?? 1);
        const allPayments = scheduleRows.flatMap((row, rowIndex) => (
            (Array.isArray(row.payments) ? row.payments : [])
                .filter(isConfirmedPayment)
                .map((payment, paymentIndex) => ({
                    payment,
                    row,
                    rowIndex,
                    paymentIndex,
                }))
        ));
        const paymentsAsOfSnapshot = allPayments.filter(({ payment }) => {
            const paymentDate = getPaymentDate(payment);
            return paymentDate
                ? paymentDate <= snapshotDate
                : Boolean(range?.isAll);
        });
        const payoffCoveredMonths = new Set();
        let confirmedPayoffStartMonth = null;
        paymentsAsOfSnapshot.forEach(({ payment, row, rowIndex }) => {
            if (payment.kind === 'payoff') {
                if (Array.isArray(payment.allocations) && payment.allocations.length) {
                    payment.allocations.forEach((allocation) => {
                        const allocationMonth = Number(allocation.month);
                        if (!Number.isFinite(allocationMonth)) return;
                        payoffCoveredMonths.add(allocationMonth);
                        if (confirmedPayoffStartMonth === null || allocationMonth < confirmedPayoffStartMonth) {
                            confirmedPayoffStartMonth = allocationMonth;
                        }
                    });
                } else {
                    const rowMonth = Number(row.month || rowIndex + 1);
                    if (Number.isFinite(rowMonth)
                        && (confirmedPayoffStartMonth === null || rowMonth < confirmedPayoffStartMonth)) {
                        confirmedPayoffStartMonth = rowMonth;
                    }
                }
            }
        });
        const disbursementDate = getDateOnly(getDisbursementDate(contract));
        const includeOutstandingForRange = range?.isAll
            || Boolean(disbursementDate && disbursementDate <= snapshotDate);

        scheduleRows.forEach((row, rowIndex) => {
            const month = Number(row.month || rowIndex + 1);
            const principal = amount(row.principal);
            const interest = amount(row.interest);
            const baseDue = roundMoney(principal + interest);
            const dueDate = getDateOnly(row.dueDate);
            const dueDay = dateNumber(dueDate);
            const rowPayments = paymentsAsOfSnapshot.filter(({ row: paymentRow, payment }) => {
                if (payment.kind === 'payoff') {
                    return (payment.allocations || []).some((allocation) => Number(allocation.month) === month);
                }
                return paymentRow === row;
            });
            const isPaidOffRow = payoffCoveredMonths.has(month)
                || (confirmedPayoffStartMonth !== null && month >= confirmedPayoffStartMonth)
                || rowPayments.some(({ payment }) => payment?.status === 'Paid off');
            const paidLatePenalty = roundMoney(rowPayments.reduce((total, item) => {
                const { payment } = item;
                if (payment.kind === 'payoff') {
                    const allocation = (payment.allocations || []).find((entry) => Number(entry.month) === month);
                    return total + (allocation
                        ? getAllocationBreakdown(payment, allocation, scheduleRows).latePenalty
                        : 0);
                }
                return total + amount(payment.penaltyAmount);
            }, 0));
            const hasRecordedSchedulePayment = (Array.isArray(row.payments) ? row.payments : [])
                .some((payment) => isConfirmedPayment(payment) && payment.kind !== 'penalty');
            const legacyPaidDate = getDateOnly(
                row.paidDate || row.customerPaidDate || row.paymentDate || row.paidAt,
            );
            const legacyPaidBySnapshot = range?.isAll
                || Boolean(legacyPaidDate && legacyPaidDate <= snapshotDate);
            const customerPaid = range?.isAll
                ? roundMoney(amount(row.customerPaid))
                : hasRecordedSchedulePayment
                    ? roundMoney(rowPayments.reduce((total, { payment }) => {
                        if (payment.kind === 'penalty') return total;
                        if (payment.kind === 'payoff') {
                            const allocation = (payment.allocations || []).find(
                                (entry) => Number(entry.month) === month,
                            );
                            return total + amount(allocation?.amount);
                        }
                        return total + amount(payment.paymentAmount);
                    }, 0))
                    : legacyPaidBySnapshot ? roundMoney(amount(row.customerPaid)) : 0;
            const otherPaid = range?.isAll
                ? roundMoney(amount(row.otherPaid))
                : hasRecordedSchedulePayment
                    ? roundMoney(rowPayments.reduce((total, { payment }) => {
                        if (payment.kind === 'penalty') return total;
                        if (payment.kind === 'payoff') {
                            const allocation = (payment.allocations || []).find(
                                (entry) => Number(entry.month) === month,
                            );
                            return total + amount(allocation?.otherAmount);
                        }
                        return total + amount(payment.otherAmount ?? payment.systemFeeAmount);
                    }, 0))
                    : legacyPaidBySnapshot ? roundMoney(amount(row.otherPaid)) : 0;
            const rawPaidBase = Math.min(baseDue, Math.max(0, customerPaid - otherPaid - paidLatePenalty));
            const paidBase = baseDue - rawPaidBase <= 0.005 ? baseDue : rawPaidBase;
            const paidRatio = baseDue > 0 ? paidBase / baseDue : 0;
            const unpaidBase = roundMoney(Math.max(0, baseDue - paidBase));
            if (includeOutstandingForRange) {
                principalCollectedAsOfSnapshot += principal * paidRatio;
            }
            const lateDays = !isPaidOffRow && unpaidBase > 0.005 && dueDay !== null && snapshotDay !== null
                ? Math.max(0, snapshotDay - dueDay)
                : 0;
            const waivedDays = amount(row.penaltyWaivedDays);
            const penaltyDays = !isPaidOffRow && unpaidBase > 0.005
                ? Math.max(range?.isAll ? amount(row.penaltyDays) : 0, Math.max(0, lateDays - waivedDays))
                : 0;
            const penaltyDue = penaltyDays * dailyPenalty;
            const penaltyOutstanding = Math.max(0, penaltyDue - paidLatePenalty);
            const otherRemaining = Math.max(0, getOtherChargesTotal(row) - otherPaid);
            if (includeOutstandingForRange) {
                dueRows.push({
                    contractId: String(contract._id || contract.id || ''),
                    contract,
                    principalOutstanding: principal * (1 - paidRatio),
                    interestOutstanding: interest * (1 - paidRatio),
                    penaltyOutstanding,
                });
            }

            if (includeOutstandingForRange
                && isContractActiveOnDate(contract, snapshotDate)
                && !isPaidOffRow
                && lateDays > 0
                && dueDate
                && dueDate <= snapshotDate) {
                const contractKey = String(contract._id || contract.id || '');
                const rowOverdueAmount = unpaidBase + penaltyOutstanding + otherRemaining;
                const existingLate = lateByContract.get(contractKey);
                if (existingLate) {
                    existingLate.value = roundMoney(existingLate.value + rowOverdueAmount);
                    existingLate.principalDue = roundMoney(existingLate.principalDue + principal * (1 - paidRatio));
                    existingLate.interestDue = roundMoney(existingLate.interestDue + interest * (1 - paidRatio));
                    existingLate.penaltyDue = roundMoney(existingLate.penaltyDue + penaltyOutstanding);
                    existingLate.lateDays = Math.max(existingLate.lateDays, lateDays);
                    if (dueDate && (!existingLate.date || dueDate < existingLate.date)) {
                        existingLate.date = dueDate;
                    }
                } else {
                    lateByContract.set(contractKey, {
                        contract,
                        contractId: contractKey,
                        contractNumber: contract?.contractNumber || '',
                        date: dueDate,
                        lateDays,
                        principalDue: roundMoney(principal * (1 - paidRatio)),
                        interestDue: roundMoney(interest * (1 - paidRatio)),
                        penaltyDue: roundMoney(penaltyOutstanding),
                        lostStatus: getDeviceLostStatus(contract),
                        contactVia: getLatestContractContactVia(contract),
                        comment: getLatestContractComment(contract),
                        value: roundMoney(rowOverdueAmount),
                    });
                }
            }

            const payments = (Array.isArray(row.payments) ? row.payments : [])
                .filter(isConfirmedPayment);
            payments.forEach((payment, paymentIndex) => {
                const paymentDate = getPaymentDate(payment);
                const collectionDate = paymentDate;
                if (!isDateInRange(collectionDate, range)) return;
                const breakdown = getPaymentBreakdown(payment, row, scheduleRows);
                paidPayments.push({
                    contractId: String(contract._id || contract.id || ''),
                    contract,
                    date: paymentDate,
                    collectionDate,
                    amount: amount(payment.paymentAmount),
                    principal: breakdown.principal,
                    interest: breakdown.interest,
                    latePenalty: breakdown.latePenalty,
                    nonCompliancePenalty: getPaymentNonComplianceAmount(payment, row, scheduleRows),
                    kind: payment.kind || 'installment',
                    key: `${contract._id || contract.id}-${month}-${payment.paymentId || paymentIndex}`,
                });
            });

            const hasPaymentRecord = (Array.isArray(row.payments) ? row.payments : []).length > 0;
            if (!hasPaymentRecord && customerPaid > 0 && !payoffCoveredMonths.has(month)) {
                const paymentDate = getDateOnly(
                    row.paidDate || row.customerPaidDate || row.paymentDate || row.paidAt,
                );
                const collectionDate = paymentDate;
                if (isDateInRange(collectionDate, range)) {
                    paidPayments.push({
                        contractId: String(contract._id || contract.id || ''),
                        contract,
                        date: paymentDate,
                        collectionDate,
                        amount: customerPaid,
                        principal: principal * paidRatio,
                        interest: interest * paidRatio,
                        latePenalty: 0,
                        nonCompliancePenalty: getPaidNonComplianceCharge(
                            row,
                            0,
                            otherPaid,
                        ),
                        kind: 'installment',
                        key: `${contract._id || contract.id}-${month}-legacy`,
                    });
                }
            }
        });

        const scheduledPrincipal = scheduleRows.reduce(
            (total, row) => total + amount(row.principal),
            0,
        );
        const unallocatedPrincipal = Math.max(
            0,
            getDisbursementAmount(contract) - scheduledPrincipal,
        );
        if (unallocatedPrincipal > 0 && includeOutstandingForRange) {
            dueRows.push({
                contractId: String(contract._id || contract.id || ''),
                contract,
                principalOutstanding: unallocatedPrincipal,
                interestOutstanding: 0,
                penaltyOutstanding: 0,
            });
        }
    });

    allDisbursedPool
        .filter((contract) => (
            !contract.paymentSchedule?.finalizedAt
            && (range?.isAll || (
                getDateOnly(getDisbursementDate(contract))
                && getDateOnly(getDisbursementDate(contract)) <= snapshotDate
            ))
        ))
        .forEach((contract) => {
            dueRows.push({
                contractId: String(contract._id || contract.id || ''),
                contract,
                principalOutstanding: getDisbursementAmount(contract),
                interestOutstanding: 0,
                penaltyOutstanding: 0,
            });
        });

    const collectedPrincipal = roundMoney(paidPayments.reduce((total, payment) => total + payment.principal, 0));
    const collectedInterest = roundMoney(paidPayments.reduce((total, payment) => total + payment.interest, 0));
    const collectedLatePenalty = roundMoney(paidPayments.reduce((total, payment) => total + payment.latePenalty, 0));
    const collectedNonCompliancePenalty = roundMoney(
        paidPayments.reduce((total, payment) => total + payment.nonCompliancePenalty, 0),
    );
    const totalCollected = roundMoney(paidPayments.reduce((total, payment) => total + payment.amount, 0));
    const principalDisbursedAsOfSnapshot = roundMoney(allDisbursedPool.reduce((total, contract) => {
        const disbursementDate = getDateOnly(getDisbursementDate(contract));
        return total + (range?.isAll || (disbursementDate && disbursementDate <= snapshotDate)
            ? getDisbursementAmount(contract)
            : 0);
    }, 0));
    const principalOutstanding = roundMoney(Math.max(
        0,
        principalDisbursedAsOfSnapshot - principalCollectedAsOfSnapshot,
    ));
    const interestOutstanding = roundMoney(
        dueRows.reduce((total, row) => total + row.interestOutstanding, 0),
    );
    const penaltyOutstanding = roundMoney(
        dueRows.reduce((total, row) => total + row.penaltyOutstanding, 0),
    );
    const principalDisbursed = roundMoney(disbursedContracts.reduce((total, contract) => (
        total + getDisbursementAmount(contract)
    ), 0));
    const lostModeDeviceCount = allContracts.filter((contract) => {
        const data = contract.data || {};
        return Boolean(data.deviceModel || data.serialNumber || data.imei)
            && ['LostMode', 'Lost Mode'].includes(data.lostMode);
    }).length;

    const activatedStatus = new Set(['activated']);
    const redeemedStatuses = new Set(['pending_redeem', 'pending_unenrole', 'redeemed']);
    const statusContracts = allContracts.filter((contract) => (
        isDateInRange(getStatusEventDate(contract), range)
    ));
    const statusGroups = [
        {
            id: 'activated',
            label: 'New',
            color: '#10b981',
            count: statusContracts.filter((contract) => activatedStatus.has(contract.status)).length,
        },
        {
            id: 'redeem',
            label: 'Redeem',
            color: '#3b82f6',
            count: statusContracts.filter((contract) => (
                redeemedStatuses.has(contract.status) && !isRenewalMarkedContract(contract)
            )).length,
        },
        {
            id: 'renew',
            label: 'Renew',
            color: '#8b5cf6',
            count: statusContracts.filter((contract) => (
                redeemedStatuses.has(contract.status) && isRenewalMarkedContract(contract)
            )).length,
        },
    ].map((group) => ({
        ...group,
        percent: statusContracts.length ? group.count / statusContracts.length * 100 : 0,
    }));

    const deviceGroups = [
        { id: 'enroled', label: 'Enroled', color: '#10b981' },
        { id: 'unenrole', label: 'Unenrole', color: '#f59e0b' },
        { id: 'pending', label: 'Pending Unenrole', color: '#3b82f6' },
    ].map((group) => ({
        ...group,
        count: allContracts.filter((contract) => (
            String(contract.deviceStatus || '').trim().toLowerCase() === group.label.toLowerCase()
        )).length,
    }));

    const renewedContractCount = disbursedContracts.filter((contract) => (
        renewedContractIds.has(String(contract._id || contract.id))
    )).length;
    const contractCounts = {
        total: disbursedContracts.length,
        renewed: renewedContractCount,
        new: disbursedContracts.length - renewedContractCount,
    };

    const dailyFinancialTotals = new Map();
    const getDailyFinancialTotals = (date) => {
        if (!dailyFinancialTotals.has(date)) {
            dailyFinancialTotals.set(date, {
                receivedAmount: 0,
                principalPaidAmount: 0,
                redeemPrincipalAmount: 0,
                nonComplianceAmount: 0,
            });
        }
        return dailyFinancialTotals.get(date);
    };
    paidPayments.forEach((payment) => {
        const totals = getDailyFinancialTotals(payment.collectionDate);
        totals.receivedAmount += payment.amount;
        totals.principalPaidAmount += payment.principal;
        if (payment.kind === 'payoff') totals.redeemPrincipalAmount += payment.principal;
        totals.nonComplianceAmount += payment.nonCompliancePenalty;
    });
    const financialTotalsByDate = Object.fromEntries(
        Array.from(dailyFinancialTotals, ([date, totals]) => [
            date,
            Object.fromEntries(Object.entries(totals).map(([key, value]) => [key, roundMoney(value)])),
        ]),
    );

    const paidDates = paidPayments.map((payment) => payment.collectionDate).filter(Boolean);
    const eventDates = [...disbursedContracts.map(getDisbursementDate), ...paidDates]
        .filter(Boolean)
        .sort();
    const chartStart = range?.isAll ? eventDates[0] : range?.start;
    const chartEnd = range?.isAll ? (eventDates[eventDates.length - 1] || today) : range?.end;
    const spanDays = chartStart && chartEnd ? (dateNumber(chartEnd) - dateNumber(chartStart) + 1) : 0;
    const automaticGranularity = range?.isAll
        ? 'month'
        : spanDays > 730
            ? 'year'
            : spanDays > 180
                ? 'month'
                : 'day';
    const granularity = ['day', 'month', 'year'].includes(requestedChartGranularity)
        ? requestedChartGranularity
        : automaticGranularity;
    const chartStartDate = granularity === 'day' && spanDays > 60
        ? addDays(chartEnd, -59)
        : chartStart;
    const chart = [];

    if (chartStartDate && chartEnd && spanDays > 0) {
        if (granularity === 'year') {
            for (let year = Number(chartStartDate.slice(0, 4)); year <= Number(chartEnd.slice(0, 4)); year += 1) {
                chart.push({ date: String(year), disbursed: 0, collected: 0 });
            }
        } else if (granularity === 'month') {
            let cursor = `${chartStartDate.slice(0, 7)}-01`;
            const lastMonth = chartEnd.slice(0, 7);
            while (cursor.slice(0, 7) <= lastMonth) {
                chart.push({ date: cursor.slice(0, 7), disbursed: 0, collected: 0 });
                const [year, month] = cursor.slice(0, 7).split('-').map(Number);
                cursor = addDays(cursor, new Date(Date.UTC(year, month, 0)).getUTCDate());
            }
        } else {
            for (let cursor = chartStartDate; cursor <= chartEnd; cursor = addDays(cursor, 1)) {
                chart.push({ date: cursor, disbursed: 0, collected: 0 });
            }
        }
    }

    const chartByDate = new Map(chart.map((point) => [point.date, point]));
    disbursedContracts.forEach((contract) => {
        const disbursedDate = getDisbursementDate(contract);
        const key = granularity === 'year'
            ? disbursedDate.slice(0, 4)
            : granularity === 'month'
                ? disbursedDate.slice(0, 7)
                : disbursedDate;
        const point = chartByDate.get(key);
        if (point) point.disbursed += getDisbursementAmount(contract);
    });
    paidPayments.forEach((payment) => {
        const collectionDate = payment.collectionDate;
        const key = granularity === 'year'
            ? collectionDate.slice(0, 4)
            : granularity === 'month'
                ? collectionDate.slice(0, 7)
                : collectionDate;
        const point = chartByDate.get(key);
        if (point) point.collected += payment.amount;
    });

    const getDetailContract = (contract) => ({
        contract,
        contractId: String(contract?._id || contract?.id || ''),
        contractNumber: contract?.contractNumber || '',
        date: getDisbursementDate(contract),
        value: 0,
    });
    const principalDisbursedDetails = disbursedContracts.map((contract) => ({
        ...getDetailContract(contract),
        value: getDisbursementAmount(contract),
    }));

    const customerDetails = new Map();
    disbursedContracts.forEach((contract) => {
        const key = getCustomerKey(contract);
        const existing = customerDetails.get(key);
        if (existing) {
            existing.contractCount += 1;
            existing.value += getDisbursementAmount(contract);
        } else {
            customerDetails.set(key, {
                ...getDetailContract(contract),
                contractCount: 1,
                value: getDisbursementAmount(contract),
            });
        }
    });

    const groupPaymentDetails = (field) => {
        const details = new Map();
        paidPayments.forEach((payment) => {
            const key = payment.contractId;
            const existing = details.get(key);
            if (existing) {
                existing.value += payment[field];
                existing.date = existing.date && existing.date > payment.date
                    ? existing.date
                    : payment.date;
            } else {
                details.set(key, {
                    ...getDetailContract(payment.contract),
                    date: payment.date,
                    value: payment[field],
                });
            }
        });
        return Array.from(details.values()).filter((detail) => detail.value > 0);
    };

    const groupOutstandingDetails = (field) => {
        const details = new Map();
        dueRows.forEach((row) => {
            const key = row.contractId;
            const existing = details.get(key);
            if (existing) {
                existing.value += row[field];
            } else {
                details.set(key, {
                    ...getDetailContract(row.contract),
                    value: row[field],
                });
            }
        });
        return Array.from(details.values()).filter((detail) => detail.value > 0);
    };

    const details = {
        principalDisbursed: principalDisbursedDetails,
        activatedContractCount: currentActivatedContracts.map((contract) => ({
            ...getDetailContract(contract),
            value: 1,
            principalValue: getDisbursementAmount(contract),
        })),
        customerCount: Array.from(customerDetails.values()).map((detail) => ({
            ...detail,
            value: 1,
        })),
        principalCollected: groupPaymentDetails('principal'),
        interestCollected: groupPaymentDetails('interest'),
        latePenaltyCollected: groupPaymentDetails('latePenalty'),
        nonCompliancePenaltyCollected: groupPaymentDetails('nonCompliancePenalty'),
        principalOutstanding: groupOutstandingDetails('principalOutstanding'),
        interestOutstanding: groupOutstandingDetails('interestOutstanding'),
        penaltyOutstanding: groupOutstandingDetails('penaltyOutstanding'),
        lostModeDeviceCount: allContracts
            .filter((contract) => {
                const data = contract.data || {};
                return Boolean(data.deviceModel || data.serialNumber || data.imei)
                    && ['LostMode', 'Lost Mode'].includes(data.lostMode);
            })
            .map((contract) => ({
                ...getDetailContract(contract),
                value: 1,
            })),
        lateCustomerCount: Array.from(lateByContract.values())
            .sort((left, right) => right.lateDays - left.lateDays || right.value - left.value),
    };

    const summary = {
        principal: principalDisbursed,
        principalDisbursed,
        activatedContractCount: currentActivatedContracts.length,
        activatedPrincipalTotal: roundMoney(currentActivatedContracts.reduce(
            (total, contract) => total + getDisbursementAmount(contract),
            0,
        )),
        customerCount: getUniqueCount(disbursedContracts),
        principalCollected: collectedPrincipal,
        interestCollected: collectedInterest,
        latePenaltyCollected: collectedLatePenalty,
        nonCompliancePenaltyCollected: collectedNonCompliancePenalty,
        principalOutstanding,
        interestOutstanding,
        penaltyOutstanding,
        lostModeDeviceCount,
        lateCustomerCount: details.lateCustomerCount.length,
        collected: totalCollected,
        collectedPenalty: roundMoney(collectedLatePenalty + collectedNonCompliancePenalty),
        outstanding: roundMoney(principalOutstanding + interestOutstanding + penaltyOutstanding),
        interest: collectedInterest,
        contractCount: disbursedContracts.length,
        paymentCount: paidPayments.length,
    };

    return {
        summary,
        details,
        chart,
        granularity,
        statusGroups,
        deviceGroups,
        contractCounts,
        statusCount: statusContracts.length,
        dailyFinancialTotals: financialTotalsByDate,
    };
}

function buildDeviceModelGroupsFromContracts(contracts, includeContract) {
    const countsByModel = new Map();

    (Array.isArray(contracts) ? contracts : []).forEach((contract) => {
        if (!includeContract(contract)) return;

        const modelValue = contract?.data?.deviceModel || contract?.data?.model;
        if (typeof modelValue !== 'string' || !modelValue.trim()) return;

        const label = modelValue.trim();
        const id = label.toLocaleLowerCase();
        const current = countsByModel.get(id) || { id, label, count: 0 };
        current.count += 1;
        countsByModel.set(id, current);
    });

    const models = Array.from(countsByModel.values())
        .sort((left, right) => right.count - left.count || left.label.localeCompare(right.label));
    const total = models.reduce((sum, model) => sum + model.count, 0);

    return models.map((model, index) => ({
        ...model,
        color: DEVICE_MODEL_COLORS[index % DEVICE_MODEL_COLORS.length],
        percent: total > 0 ? (model.count / total) * 100 : 0,
    }));
}

export function buildDeviceModelGroups(contracts, statusFilter = 'all') {
    const redeemedStatuses = new Set(['pending_redeem', 'pending_unenrole', 'redeemed']);
    return buildDeviceModelGroupsFromContracts(contracts, (contract) => {
        const status = String(contract?.status || '').trim().toLowerCase();
        if (statusFilter === 'activated') return status === 'activated';
        if (statusFilter === 'redeem') {
            return redeemedStatuses.has(status) && !isRenewalMarkedContract(contract);
        }
        return true;
    });
}

export function buildDeviceModelPawnPriceGroups(contracts) {
    const groupsByModel = new Map();

    (Array.isArray(contracts) ? contracts : []).forEach((contract) => {
        const modelValue = contract?.data?.deviceModel || contract?.data?.model;
        if (typeof modelValue !== 'string' || !modelValue.trim()) return;

        const label = modelValue.trim();
        const id = label.toLocaleLowerCase();
        const group = groupsByModel.get(id) || {
            id,
            label,
            count: 0,
            priceCount: 0,
            minPrice: null,
            maxPrice: null,
        };
        group.count += 1;

        const pawnPrice = amount(contract?.data?.pawnPrice);
        if (pawnPrice > 0) {
            group.priceCount += 1;
            group.minPrice = group.minPrice === null ? pawnPrice : Math.min(group.minPrice, pawnPrice);
            group.maxPrice = group.maxPrice === null ? pawnPrice : Math.max(group.maxPrice, pawnPrice);
        }
        groupsByModel.set(id, group);
    });

    return Array.from(groupsByModel.values()).sort((left, right) => (
        (right.maxPrice ?? -Infinity) - (left.maxPrice ?? -Infinity)
        || left.label.localeCompare(right.label)
    ));
}

export function buildContractBarSeries(
    contracts,
    range,
    requestedGranularity = 'auto',
    today = getCambodiaDate(),
    dailyFinancialTotals = {},
) {
    const allContracts = Array.isArray(contracts) ? contracts : [];
    const allDisbursedPool = allContracts.filter(hasDisbursedRecord);
    const renewedContractIds = getRenewedContractIds(allDisbursedPool, () => true, {
        includeRenewalMarkedContracts: false,
    });
    const disbursedContracts = allDisbursedPool.filter((contract) => (
        isDateInRange(getDisbursementDate(contract), range)
    ));
    const amounts = disbursedContracts.reduce((totals, contract) => {
        const value = getDisbursementAmount(contract);
        const isRenewed = renewedContractIds.has(String(contract._id || contract.id));
        totals.total += value;
        totals[isRenewed ? 'renewed' : 'new'] += value;
        return totals;
    }, { total: 0, new: 0, renewed: 0 });
    const cashTotals = Object.entries(dailyFinancialTotals || {}).reduce((totals, [date, daily]) => {
        if (!isDateInRange(date, range)) return totals;
        totals.received += amount(daily.receivedAmount);
        totals.principal += amount(daily.principalPaidAmount);
        totals.redeem += amount(daily.redeemPrincipalAmount);
        totals.nonCompliance += amount(daily.nonComplianceAmount);
        return totals;
    }, { received: 0, principal: 0, redeem: 0, renewal: amounts.renewed, nonCompliance: 0 });
    Object.keys(amounts).forEach((key) => {
        amounts[key] = roundMoney(amounts[key]);
    });
    Object.keys(cashTotals).forEach((key) => {
        cashTotals[key] = roundMoney(cashTotals[key]);
    });

    const eventDates = [
        ...disbursedContracts.map(getDisbursementDate),
        ...Object.keys(dailyFinancialTotals || {}).filter((date) => isDateInRange(date, range)),
    ].filter(Boolean).sort();

    const start = range?.isAll ? eventDates[0] : range?.start;
    const end = range?.isAll ? (eventDates[eventDates.length - 1] || today) : range?.end;
    const spanDays = start && end ? (dateNumber(end) - dateNumber(start) + 1) : 0;

    let resolvedGranularity = requestedGranularity;
    if (spanDays > 730) {
        resolvedGranularity = 'year';
    } else if (!['day', 'month', 'year'].includes(resolvedGranularity)) {
        if (range?.isAll) {
            resolvedGranularity = 'month';
        } else if (spanDays <= 45) {
            resolvedGranularity = 'day';
        } else if (spanDays <= 730) {
            resolvedGranularity = 'month';
        } else {
            resolvedGranularity = 'year';
        }
    }

    if (!start || !end || spanDays <= 0 || (range?.isAll && eventDates.length === 0)) {
        return { granularity: resolvedGranularity, points: [], amounts, cashTotals, spanDays };
    }

    const createPoint = (date) => ({
        date,
        total: 0,
        new: 0,
        renewed: 0,
        disbursedAmount: 0,
        newDisbursedAmount: 0,
        renewedDisbursedAmount: 0,
        receivedAmount: 0,
        principalPaidAmount: 0,
        redeemPrincipalAmount: 0,
        nonComplianceAmount: 0,
    });
    const points = [];
    if (resolvedGranularity === 'year') {
        const startYear = Number(start.slice(0, 4));
        const endYear = Math.max(
            Number(end.slice(0, 4)),
            range?.isAll ? Number(today.slice(0, 4)) : 0,
        );
        for (let year = startYear; year <= endYear; year += 1) {
            const key = String(year);
            points.push(createPoint(key));
        }
    } else if (resolvedGranularity === 'month') {
        let cursor = range?.isAll
            ? `${start.slice(0, 4)}-01-01`
            : `${start.slice(0, 7)}-01`;
        const lastMonth = range?.isAll
            ? `${Math.max(Number(end.slice(0, 4)), Number(today.slice(0, 4)))}-12`
            : end.slice(0, 7);
        while (cursor.slice(0, 7) <= lastMonth) {
            const key = cursor.slice(0, 7);
            points.push(createPoint(key));
            const [year, month] = key.split('-').map(Number);
            cursor = addDays(cursor, new Date(Date.UTC(year, month, 0)).getUTCDate());
        }
    } else {
        const dayStart = range?.isAll && spanDays > 60 ? addDays(end, -59) : start;
        for (let cursor = dayStart; cursor <= end; cursor = addDays(cursor, 1)) {
            points.push(createPoint(cursor));
        }
    }

    const byKey = new Map(points.map((point) => [point.date, point]));
    disbursedContracts.forEach((contract) => {
        const disbursedDate = getDisbursementDate(contract);
        if (!disbursedDate) return;
        const key = resolvedGranularity === 'year'
            ? disbursedDate.slice(0, 4)
            : resolvedGranularity === 'month'
                ? disbursedDate.slice(0, 7)
                : disbursedDate;
        const bucket = byKey.get(key);
        if (!bucket) return;
        bucket.total += 1;
        const disbursedAmount = getDisbursementAmount(contract);
        bucket.disbursedAmount += disbursedAmount;
        if (renewedContractIds.has(String(contract._id || contract.id))) {
            bucket.renewed += 1;
            bucket.renewedDisbursedAmount += disbursedAmount;
        } else {
            bucket.new += 1;
            bucket.newDisbursedAmount += disbursedAmount;
        }
    });

    Object.entries(dailyFinancialTotals || {}).forEach(([date, daily]) => {
        if (!isDateInRange(date, range)) return;
        const key = resolvedGranularity === 'year'
            ? date.slice(0, 4)
            : resolvedGranularity === 'month'
                ? date.slice(0, 7)
                : date;
        const bucket = byKey.get(key);
        if (!bucket) return;
        bucket.receivedAmount += amount(daily.receivedAmount);
        bucket.principalPaidAmount += amount(daily.principalPaidAmount);
        bucket.redeemPrincipalAmount += amount(daily.redeemPrincipalAmount);
        bucket.nonComplianceAmount += amount(daily.nonComplianceAmount);
    });

    points.forEach((point) => {
        [
            'disbursedAmount',
            'newDisbursedAmount',
            'renewedDisbursedAmount',
            'receivedAmount',
            'principalPaidAmount',
            'redeemPrincipalAmount',
            'nonComplianceAmount',
        ].forEach((key) => {
            point[key] = roundMoney(point[key]);
        });
    });

    return { granularity: resolvedGranularity, points, amounts, cashTotals, spanDays };
}
