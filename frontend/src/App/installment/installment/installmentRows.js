import {
    getAutoWaive,
    getDateDayNumber,
    getOtherChargesTotal,
    getPaidLateDetails,
} from './repaymentScheduleUtils.js';

const roundMoney = (value) => Math.round((Number(value) + Number.EPSILON) * 100) / 100;

const getCommentMonthKey = (value) => {
    if (!value) return '';
    const date = value instanceof Date ? value : new Date(value);
    if (!Number.isFinite(date.getTime())) return '';
    const parts = new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Asia/Phnom_Penh',
        year: 'numeric',
        month: '2-digit',
    }).formatToParts(date);
    const values = Object.fromEntries(parts.map(({ type, value: partValue }) => [type, partValue]));
    return `${values.year}-${values.month}`;
};

const getInstallmentComment = (contract, row) => {
    const dueMonth = getCommentMonthKey(row.dueDate);
    if (!dueMonth) return '';
    const comments = Array.isArray(contract.comments) ? contract.comments : [];
    const installmentComment = comments
        .map((comment, index) => ({ comment, index }))
        .filter(({ comment }) => getCommentMonthKey(comment.createdAt) === dueMonth)
        .sort((left, right) => (
            (new Date(right.comment.createdAt || 0).getTime() || 0)
            - (new Date(left.comment.createdAt || 0).getTime() || 0)
            || left.index - right.index
        ))[0]?.comment;
    return String(
        installmentComment?.text
        || installmentComment?.comment
        || '',
    ).trim();
};

const getCambodiaDate = () => {
    const parts = new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Asia/Phnom_Penh',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
    }).formatToParts(new Date());
    const values = Object.fromEntries(parts.map(({ type, value }) => [type, value]));
    return `${values.year}-${values.month}-${values.day}`;
};

export const getInstallmentRows = (contracts, today = getCambodiaDate()) => {
    const todayDay = getDateDayNumber(today);
    return contracts.flatMap((contract) => {
        const schedule = contract.paymentSchedule;
        if (!schedule || !Array.isArray(schedule.rows) || schedule.rows.length === 0) return [];
        return schedule.rows.map((row, index) => {
            const principal = Number(row.principal) || 0;
            const interest = Number(row.interest) || 0;
            const customerPaid = Number(row.customerPaid) || 0;
            const otherPaid = Number(row.otherPaid) || 0;
            const otherDue = getOtherChargesTotal(row);
            const configuredPenaltyAmount = Number(contract.dailyPenaltyAmount ?? 1);
            const dailyPenaltyAmount = Number.isFinite(configuredPenaltyAmount) && configuredPenaltyAmount >= 0
                ? configuredPenaltyAmount
                : 1;
            const baseAmount = principal + interest;
            const outstandingBeforePenalty = Math.max(0, baseAmount - Math.max(0, customerPaid - otherPaid));
            const dueDay = getDateDayNumber(row.dueDate);
            const daysFromDue = dueDay === null ? null : dueDay - todayDay;
            const paidLateDetails = getPaidLateDetails(row, dailyPenaltyAmount);
            const lateDays = outstandingBeforePenalty > 0
                ? daysFromDue !== null && daysFromDue < 0 ? Math.abs(daysFromDue) : 0
                : paidLateDetails.lateDays;
            const waivedDays = Number(row.penaltyWaivedDays) || 0;
            const penaltyDays = outstandingBeforePenalty > 0
                ? Math.max(Number(row.penaltyDays) || 0, lateDays - waivedDays)
                : paidLateDetails.penaltyDays;
            const penalty = outstandingBeforePenalty > 0
                ? roundMoney(penaltyDays * dailyPenaltyAmount)
                : paidLateDetails.penalty;
            const totalDue = roundMoney(baseAmount + penalty + otherDue);
            const remainingDue = Math.max(0, totalDue - customerPaid);
            const hasPendingPayment = (row.payments || []).some((payment) => payment.status === 'Pending Paid');
            const dueStatus = hasPendingPayment
                ? 'Pending Paid'
                : remainingDue <= 0.005
                    ? 'Paid'
                    : lateDays > 0
                        ? 'Overdue'
                        : daysFromDue === 0
                            ? 'Due Today'
                            : 'Upcoming';

            return {
                id: `${contract._id}-${row.month || index + 1}`,
                contract,
                row,
                installment: row.month || index + 1,
                dueDay,
                daysFromDue,
                lateDays,
                penaltyDays,
                dailyPenaltyAmount,
                principal,
                interest,
                customerPaid,
                otherDue,
                penalty,
                totalDue,
                remainingDue,
                dueStatus,
            };
        });
    });
};

const DUE_STATUS_PRIORITY = {
    Overdue: 0,
    'Due Today': 1,
    Upcoming: 2,
    'Pending Paid': 3,
    Paid: 4,
};

export const sortInstallmentRowsByDueStatus = (rows) => [...rows].sort((left, right) => {
    const leftPriority = DUE_STATUS_PRIORITY[left.dueStatus] ?? 5;
    const rightPriority = DUE_STATUS_PRIORITY[right.dueStatus] ?? 5;
    if (leftPriority !== rightPriority) return leftPriority - rightPriority;

    if (left.dueStatus === 'Overdue') {
        const lateDiff = (Number(right.lateDays) || 0) - (Number(left.lateDays) || 0);
        if (lateDiff !== 0) return lateDiff;
    }

    const leftDueDay = left.dueDay ?? Number.MAX_SAFE_INTEGER;
    const rightDueDay = right.dueDay ?? Number.MAX_SAFE_INTEGER;
    if (leftDueDay !== rightDueDay) return leftDueDay - rightDueDay;

    return String(left.contract?.contractNumber || '').localeCompare(
        String(right.contract?.contractNumber || ''),
    );
});

export const getCurrentInstallmentRows = (installmentRows) => {
    const rowsByContract = new Map();
    installmentRows.forEach((item) => {
        const contractId = String(item.contract._id);
        const contractRows = rowsByContract.get(contractId) || [];
        contractRows.push(item);
        rowsByContract.set(contractId, contractRows);
    });

    return Array.from(rowsByContract.values()).map((contractRows) => {
        contractRows.sort((left, right) => left.installment - right.installment);
        const nextDueInstallment = contractRows.find((item) => (
            item.remainingDue > 0.005 || item.dueStatus === 'Pending Paid'
        ));
        return nextDueInstallment
            ? nextDueInstallment
            : contractRows[contractRows.length - 1];
    }).filter(Boolean);
};

export const getUnpaidInstallmentRows = (
    contracts,
    { fromDate = '', toDate = '', today } = {},
) => {
    const fromDay = getDateDayNumber(fromDate);
    const toDay = getDateDayNumber(toDate);
    return getInstallmentRows(contracts, today).filter((item) => (
        item.remainingDue > 0.005
        && item.dueDay !== null
        && (fromDay === null || item.dueDay >= fromDay)
        && (toDay === null || item.dueDay <= toDay)
    ));
};

export const getInstallmentReportRows = (
    contracts,
    { fromDate = '', toDate = '', today } = {},
) => {
    const fromDay = getDateDayNumber(fromDate);
    const toDay = getDateDayNumber(toDate);
    const payoffMonthsByContract = new Map();
    const activePayoffMonthsByContract = new Map();
    const payoffPaymentsByContractMonth = new Map();

    contracts.forEach((contract) => {
        const scheduleRows = Array.isArray(contract.paymentSchedule?.rows)
            ? contract.paymentSchedule.rows
            : [];
        const payoffPaymentsByMonth = new Map();
        const payoffMonths = new Set();
        const activePayoffMonths = new Set();
        scheduleRows.forEach((row, index) => {
            const payments = Array.isArray(row.payments) ? row.payments : [];
            payments.forEach((payment) => {
                if (payment.kind !== 'payoff' || payment.status === 'Rejected') return;
                const allocations = Array.isArray(payment.allocations) && payment.allocations.length
                    ? payment.allocations
                    : [{ month: Number(row.month || index + 1) }];
                allocations.forEach((allocation) => {
                    const month = Number(allocation.month);
                    if (!Number.isFinite(month)) return;
                    activePayoffMonths.add(month);
                    if (!['Paid', 'Paid off'].includes(payment.status)) return;
                    payoffMonths.add(month);
                    payoffPaymentsByMonth.set(month, {
                        payment,
                        amount: Number(allocation.amount) || 0,
                    });
                });
            });
        });
        payoffMonthsByContract.set(String(contract._id), payoffMonths);
        activePayoffMonthsByContract.set(String(contract._id), activePayoffMonths);
        payoffPaymentsByContractMonth.set(String(contract._id), payoffPaymentsByMonth);
    });

    return getInstallmentRows(contracts, today)
        .filter((item) => (
            item.dueDay !== null
            && (fromDay === null || item.dueDay >= fromDay)
            && (toDay === null || item.dueDay <= toDay)
        ))
        .map((item) => {
            const payments = Array.isArray(item.row.payments) ? item.row.payments : [];
            const confirmedPayments = payments.filter((payment) => (
                ['Paid', 'Paid off'].includes(payment.status)
                && payment.kind !== 'penalty'
            ));
            const payoffPayments = payments.filter((payment) => (
                payment.status !== 'Rejected'
                && payment.kind === 'payoff'
            ));
            const confirmedPayoff = payoffPayments.some((payment) => (
                ['Paid', 'Paid off'].includes(payment.status)
            ));
            const confirmedPayoffMonths = payoffMonthsByContract.get(String(item.contract._id));
            const activePayoffMonths = activePayoffMonthsByContract.get(String(item.contract._id));
            const isConfirmedPayoffMonth = confirmedPayoffMonths?.has(item.installment) || false;
            const termMonths = Number(item.contract.paymentSchedule.termMonths)
                || item.contract.paymentSchedule.rows.length;
            const isFinalInstallment = Number(item.installment) === Number(termMonths);
            const isPayoff = isFinalInstallment
                || payoffPayments.length > 0
                || activePayoffMonths?.has(item.installment)
                || false;
            const payoffPayment = payoffPaymentsByContractMonth
                .get(String(item.contract._id))
                ?.get(item.installment);
            const latestPayment = payments
                .filter((payment) => payment.status !== 'Rejected' && payment.kind !== 'penalty')
                .pop();
            const latestConfirmedPayment = confirmedPayments[confirmedPayments.length - 1];
            const paymentDate = payoffPayment?.payment.date
                || latestConfirmedPayment?.date
                || item.row.paidDate
                || item.row.customerPaidDate
                || item.row.paymentDate
                || item.row.paidAt;
            const paymentTime = payoffPayment?.payment.time
                || latestConfirmedPayment?.time
                || item.row.paidTime;
            const recordedCustomerPaid = Number(item.row.customerPaid) || 0;
            const customerPaid = recordedCustomerPaid > 0
                ? recordedCustomerPaid
                : payoffPayment?.amount || 0;
            const autoWaive = getAutoWaive(latestPayment, item.dailyPenaltyAmount, item.row.dueDate);
            const isPaid = Boolean(paymentDate) && customerPaid > 0.005;

            return {
                ...item,
                paidDate: paymentDate,
                paidTime: paymentTime,
                customerPaid,
                waiveDays: autoWaive?.days || 0,
                waiveAmount: autoWaive?.amount || 0,
                comment: getInstallmentComment(item.contract, item.row),
                isPaid,
                isPayoff,
                dueStatus: isConfirmedPayoffMonth || confirmedPayoff ? 'Paid off' : item.dueStatus,
            };
        });
};

export const filterInstallmentRowsByPaymentType = (rows, type = 'all') => rows.filter((item) => {
    if (type === 'payoff') return item.isPayoff;
    if (type === 'principal') return !item.isPayoff;
    return true;
});

const REDEEM_CONTRACT_STATUSES = new Set(['pending_redeem', 'pending_unenrole', 'redeemed']);

export const filterInstallmentContractsByStatus = (contracts, status = 'all') => contracts.filter((contract) => {
    if (status === 'redeem') return REDEEM_CONTRACT_STATUSES.has(contract.status);
    if (status === 'activated') return contract.status === 'activated';

    const redemptionType = String(contract.redemption?.type || contract.redemption?.status || '').toLowerCase();
    if (status === 'loah') return redemptionType === 'redeem';
    if (status === 'payoff') return redemptionType === 'renew';
    return true;
});

export const filterInstallmentRowsByPaymentStatus = (rows, status = 'all') => rows.filter((item) => {
    if (status === 'paid') return item.isPaid;
    if (status === 'unpaid') return !item.isPaid;
    return true;
});

export const filterInstallmentRowsByDueStatus = (rows, status = 'all') => rows.filter((item) => {
    const isUnpaid = item.isPaid !== undefined
        ? !item.isPaid
        : item.remainingDue > 0.005;
    if (status === 'due3') return item.daysFromDue === 3 && isUnpaid;
    if (status === 'due1') return item.daysFromDue === 1 && isUnpaid;
    if (status === 'today') return item.daysFromDue === 0 && isUnpaid;
    if (status === 'overdue') return item.lateDays > 0 && isUnpaid;
    return true;
});
