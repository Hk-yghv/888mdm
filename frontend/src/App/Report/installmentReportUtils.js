import { getLocalDateKey } from './activatedReportUtils.js';

const REDEEM_STATUSES = new Set(['pending_redeem', 'pending_unenrole', 'redeemed']);
const ACTIVE_STATUSES = new Set(['activated', ...REDEEM_STATUSES]);
const CUSTOMER_HISTORY_STATUSES = new Set([...ACTIVE_STATUSES, 'terminated']);

function getCustomerKey(value) {
    return String(value || '').trim().toLocaleLowerCase();
}

function getOldCustomerKeys(contracts) {
    const contractsByCustomer = new Map();
    for (const contract of contracts) {
        if (!CUSTOMER_HISTORY_STATUSES.has(contract.status)
            || !contract.paymentSchedule?.finalizedAt
            || !Array.isArray(contract.paymentSchedule?.rows)) continue;
        const customerKey = getCustomerKey(contract.data?.customerId || contract._id);
        if (!customerKey) continue;
        const contractIds = contractsByCustomer.get(customerKey) || new Set();
        contractIds.add(String(contract._id));
        contractsByCustomer.set(customerKey, contractIds);
    }
    return new Set([...contractsByCustomer]
        .filter(([, contractIds]) => contractIds.size >= 2)
        .map(([customerKey]) => customerKey));
}

const toAmount = (value) => {
    const amount = Number(String(value ?? '').replace(/[$,\s]/g, ''));
    return Number.isFinite(amount) ? amount : 0;
};

const roundMoney = (value) => Math.round((value + Number.EPSILON) * 100) / 100;

function getDateOrder(value) {
    const dateKey = getLocalDateKey(value);
    if (!dateKey) return 0;
    if (typeof value === 'string' && /^\d{1,2}[-/]\d{1,2}[-/]\d{4}(?:\s|$)/.test(value.trim())) {
        return Date.parse(`${dateKey}T00:00:00Z`) || 0;
    }
    const timestamp = new Date(value).getTime();
    return Number.isFinite(timestamp) ? timestamp : Date.parse(`${dateKey}T00:00:00Z`) || 0;
}

const getDayNumber = (dateKey) => {
    if (!dateKey) return null;
    const [year, month, day] = dateKey.split('-').map(Number);
    return Math.floor(Date.UTC(year, month - 1, day) / 86400000);
};

export function getInstallmentReportSubBrandKey(value) {
    const id = String(value?._id || value?.subBrandId?._id || value?.subBrandId || '').trim();
    if (id) return `id:${id}`;
    const name = String(value?.subBrand || value?.name || '').trim().toLocaleLowerCase();
    return name ? `name:${name}` : 'unassigned';
}

export function getCurrentMonthRange(now = new Date()) {
    const today = getLocalDateKey(now);
    if (!today) return { fromDate: '', toDate: '', start: null, end: null };
    const [year, month] = today.split('-').map(Number);
    const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
    const monthKey = `${year}-${String(month).padStart(2, '0')}`;
    const fromDate = `${monthKey}-01`;
    const toDate = `${monthKey}-${String(lastDay).padStart(2, '0')}`;

    return {
        fromDate,
        toDate,
        start: new Date(year, month - 1, 1, 12),
        end: new Date(year, month - 1, lastDay, 12),
    };
}

function getPenaltyPaymentType(payment, contract) {
    if (payment.paymentType) return payment.paymentType;
    if (payment.kind === 'payoff') return 'Pay off';
    if (payment.kind !== 'penalty') return 'Paid';

    const penalties = (contract.paymentSchedule?.rows || [])
        .flatMap((row) => row.payments || [])
        .filter((item) => item.kind === 'penalty')
        .sort((left, right) => new Date(left.recordedAt || left.date || 0) - new Date(right.recordedAt || right.date || 0));
    const index = penalties.findIndex((item) => (
        (payment.paymentId && item.paymentId === payment.paymentId)
        || (payment.orReceipt && item.orReceipt === payment.orReceipt)
        || item === payment
    ));
    return `Non-Compliance-${index >= 0 ? index + 1 : 1}`;
}

function buildInstallmentRecord(contract, row, index, today) {
    const principal = toAmount(row.principal);
    const interest = toAmount(row.interest);
    const baseAmount = principal + interest;
    const customerPaid = toAmount(row.customerPaid);
    const otherPaid = toAmount(row.otherPaid);
    const otherDue = (Array.isArray(row.otherCharges) ? row.otherCharges : [])
        .reduce((total, charge) => total + toAmount(charge.amount), 0);
    const corePaid = Math.max(0, customerPaid - otherPaid);
    const outstandingBase = Math.max(0, baseAmount - corePaid);
    const dueDate = getLocalDateKey(row.dueDate);
    const daysFromDue = dueDate
        ? getDayNumber(dueDate) - getDayNumber(today)
        : null;
    const lateDays = outstandingBase > 0 && daysFromDue !== null && daysFromDue < 0
        ? Math.abs(daysFromDue)
        : 0;
    const waivedDays = toAmount(row.penaltyWaivedDays);
    const penaltyDays = outstandingBase > 0
        ? Math.max(toAmount(row.penaltyDays), lateDays - waivedDays)
        : 0;
    const configuredDailyPenalty = Number(contract.dailyPenaltyAmount ?? 1);
    const dailyPenaltyAmount = Number.isFinite(configuredDailyPenalty) && configuredDailyPenalty >= 0
        ? configuredDailyPenalty
        : 1;
    const penalty = outstandingBase > 0
        ? roundMoney(Math.max(0, penaltyDays) * dailyPenaltyAmount)
        : 0;
    const totalDue = roundMoney(baseAmount + penalty + otherDue);
    const remainingDue = Math.max(0, totalDue - customerPaid);
    const payments = (Array.isArray(row.payments) ? row.payments : [])
        .filter((payment) => payment.status !== 'Rejected');
    const hasPendingPayment = payments.some((payment) => (
        payment.status === 'Pending Paid' && payment.kind !== 'penalty'
    ));
    const isPaid = remainingDue <= 0.005 && !hasPendingPayment;
    const dueStatus = hasPendingPayment
        ? 'Pending Check'
        : isPaid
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
        dueDate,
        daysFromDue,
        lateDays,
        principal,
        interest,
        baseAmount,
        customerPaid,
        otherDue,
        otherPaid,
        penalty,
        penaltyDays,
        dailyPenaltyAmount,
        totalDue,
        remainingDue,
        payments,
        dueStatus,
        isPaid,
    };
}

function matchesFilters(record, { fromDate, toDate, subBrand }) {
    if (subBrand && getInstallmentReportSubBrandKey(record.contract.data || {}) !== subBrand) return false;
    if (fromDate && (!record.dueDate || record.dueDate < fromDate)) return false;
    if (toDate && (!record.dueDate || record.dueDate > toDate)) return false;
    return true;
}

function getRecords(contracts, filters = {}, today = getLocalDateKey(new Date())) {
    return contracts
        .filter((contract) => ACTIVE_STATUSES.has(contract.status)
            && Boolean(contract.paymentSchedule?.finalizedAt)
            && Array.isArray(contract.paymentSchedule?.rows))
        .flatMap((contract) => contract.paymentSchedule.rows
            .map((row, index) => buildInstallmentRecord(contract, row, index, today))
            .filter((record) => matchesFilters(record, filters)));
}

export function getInstallmentReportDetailRows(contracts, filters = {}, today) {
    const records = getRecords(contracts, filters, today);
    return records.flatMap((record) => {
        const payments = record.payments.length ? record.payments : [null];
        if (filters.status === 'paid' && !record.isPaid) return [];
        if (filters.status === 'unpaid' && record.isPaid) return [];

        return payments.map((payment, index) => ({
            ...record,
            id: `${record.id}-${payment?.paymentId || payment?.orReceipt || index}`,
            payment,
            paymentType: payment ? getPenaltyPaymentType(payment, record.contract) : '',
        }));
    });
}

function getPaidLatePenalty(record) {
    const acceptedPayments = record.payments.filter((payment) => (
        payment.status === 'Paid' && payment.kind !== 'penalty'
    ));
    const explicitPenalty = acceptedPayments.reduce((total, payment) => (
        total + toAmount(payment.penaltyAmount)
    ), 0);
    const amountAboveBase = Math.max(0, record.customerPaid - record.otherPaid - record.baseAmount);
    const savedPenalty = toAmount(record.row.penaltyDays) * record.dailyPenaltyAmount;
    const penaltyPaid = Math.max(explicitPenalty, amountAboveBase);
    const penaltyLimit = Math.max(explicitPenalty, savedPenalty, record.penalty, amountAboveBase);
    return Math.min(penaltyPaid, penaltyLimit);
}

export function summarizeInstallmentReport(contracts, filters = {}, today) {
    const groups = new Map();
    const oldCustomerKeys = getOldCustomerKeys(contracts);
    const records = getRecords(contracts, filters, today);

    for (const record of records) {
        const { contract } = record;
        const data = contract.data || {};
        const subBrandKey = getInstallmentReportSubBrandKey(data);
        const brand = String(data.brand || '—').trim() || '—';
        const subBrand = String(data.subBrand || '—').trim() || '—';
        const key = `${String(data.brandId?._id || data.brandId || brand)}::${subBrandKey}`;
        let group = groups.get(key);
        if (!group) {
            group = {
                key,
                brand,
                subBrand,
                contracts: new Map(),
                customers: new Set(),
                oldCustomers: new Set(),
                activatedCustomers: new Set(),
                oldActivatedCustomers: new Set(),
                redeemCustomers: new Set(),
                oldRedeemCustomers: new Set(),
                amount: 0,
                interestTotal: 0,
                interestPaid: 0,
                principalTotal: 0,
                principalPaid: 0,
                latePenaltyTotal: 0,
                latePenaltyPaid: 0,
                nonComplianceTotal: 0,
                nonCompliancePaid: 0,
                otherTotal: 0,
                otherPaid: 0,
                lastDvReceipt: '',
                lastDvDate: 0,
                lastOrReceipt: '',
                lastOrDate: 0,
            };
            groups.set(key, group);
        }

        const contractId = String(contract._id);
        if (!group.contracts.has(contractId)) {
            group.contracts.set(contractId, contract);
            const customerId = getCustomerKey(data.customerId || contract._id);
            const isOldCustomer = oldCustomerKeys.has(customerId);
            group.customers.add(customerId);
            if (isOldCustomer) group.oldCustomers.add(customerId);
            if (contract.status === 'activated') {
                group.activatedCustomers.add(customerId);
                if (isOldCustomer) group.oldActivatedCustomers.add(customerId);
            }
            if (REDEEM_STATUSES.has(contract.status)) {
                group.redeemCustomers.add(customerId);
                if (isOldCustomer) group.oldRedeemCustomers.add(customerId);
            }
            group.amount += toAmount(contract.paymentSchedule.amount ?? data.pawnPrice);

            const dvReceipt = contract.disbursement?.dvReceipt;
            const dvDate = getDateOrder(contract.disbursement?.date || contract.disbursement?.recordedAt);
            if (dvReceipt && dvDate >= group.lastDvDate) {
                group.lastDvDate = dvDate;
                group.lastDvReceipt = dvReceipt;
            }

            for (const scheduleRow of contract.paymentSchedule.rows) {
                for (const payment of scheduleRow.payments || []) {
                    if (payment.status === 'Rejected' || !payment.orReceipt) continue;
                    const paymentDate = getDateOrder(payment.recordedAt || payment.date);
                    if (paymentDate >= group.lastOrDate) {
                        group.lastOrDate = paymentDate;
                        group.lastOrReceipt = payment.orReceipt;
                    }
                }
                for (const payment of (Array.isArray(contract.redemption?.otherPayments) ? contract.redemption.otherPayments : [])) {
                    if (!payment.orReceipt) continue;
                    const paymentDate = getDateOrder(payment.recordedAt || payment.date);
                    if (paymentDate >= group.lastOrDate) {
                        group.lastOrDate = paymentDate;
                        group.lastOrReceipt = payment.orReceipt;
                    }
                }
            }
        }

        group.principalTotal += record.principal;
        group.interestTotal += record.interest;

        const paidLatePenalty = getPaidLatePenalty(record);
        const latePenaltyTotal = Math.max(record.penalty, paidLatePenalty);
        const paidCoreAmount = Math.min(
            record.baseAmount,
            Math.max(0, record.customerPaid - record.otherPaid - paidLatePenalty),
        );
        const paidRatio = record.baseAmount > 0 ? paidCoreAmount / record.baseAmount : 0;
        group.principalPaid += record.principal * paidRatio;
        group.interestPaid += record.interest * paidRatio;
        group.latePenaltyTotal += latePenaltyTotal;
        group.latePenaltyPaid += paidLatePenalty;
        group.otherTotal += record.otherDue;
        group.otherPaid += Math.min(record.otherDue, record.otherPaid);

        for (const payment of record.payments) {
            if (payment.kind !== 'penalty') continue;
            if (payment.status !== 'Rejected') group.nonComplianceTotal += toAmount(payment.paymentAmount);
            if (payment.status === 'Paid') group.nonCompliancePaid += toAmount(payment.paymentAmount);
        }
    }

    return [...groups.values()]
        .map((group) => {
            const coreWithLateTotal = group.principalTotal + group.interestTotal + group.latePenaltyTotal;
            const coreWithLatePaid = group.principalPaid + group.interestPaid + group.latePenaltyPaid;
            const allTotal = coreWithLateTotal + group.nonComplianceTotal + group.otherTotal;
            const allPaid = coreWithLatePaid + group.nonCompliancePaid + group.otherPaid;
            return {
                ...group,
                totalCustomers: group.customers.size,
                oldCustomers: group.oldCustomers.size,
                activatedCustomers: group.activatedCustomers.size,
                oldActivatedCustomers: group.oldActivatedCustomers.size,
                redeemCustomers: group.redeemCustomers.size,
                oldRedeemCustomers: group.oldRedeemCustomers.size,
                principalInterestLateTotal: coreWithLateTotal,
                principalInterestLatePaid: coreWithLatePaid,
                principalInterestLatePaidPercent: coreWithLateTotal > 0 ? coreWithLatePaid / coreWithLateTotal : 0,
                principalInterestLateNonComplianceTotal: allTotal,
                principalInterestLateNonCompliancePaid: allPaid,
                principalInterestLateNonCompliancePaidPercent: allTotal > 0 ? allPaid / allTotal : 0,
                outstandingBalance: Math.max(0, allTotal - allPaid),
                unpaidPercent: allTotal > 0 ? Math.max(0, allTotal - allPaid) / allTotal : 0,
            };
        })
        .sort((left, right) => left.brand.localeCompare(right.brand)
            || left.subBrand.localeCompare(right.subBrand));
}
