import { getLocalDateKey } from './activatedReportUtils.js';

const toAmount = (value) => {
    const amount = Number(String(value ?? '').replace(/[$,\s]/g, ''));
    return Number.isFinite(amount) ? amount : 0;
};

const roundMoney = (value) => Math.round((value + Number.EPSILON) * 100) / 100;
const getDayNumber = (dateKey) => {
    if (!dateKey) return null;
    const [year, month, day] = dateKey.split('-').map(Number);
    return Math.floor(Date.UTC(year, month - 1, day) / 86400000);
};

function getEventDate(record) {
    return getLocalDateKey(record?.date || record?.createdAt);
}

function getEventTimeMinutes(record) {
    const match = String(record?.time || '').trim().match(/^(\d{1,2}):([0-5]\d)\s*(AM|PM)$/i);
    if (!match) return null;

    const hour = Number(match[1]);
    if (hour < 1 || hour > 12) return null;
    return (hour % 12 + (match[3].toUpperCase() === 'PM' ? 12 : 0)) * 60 + Number(match[2]);
}

function compareEventTimes(leftTime, rightTime) {
    if (leftTime === null) return rightTime === null ? 0 : 1;
    if (rightTime === null) return -1;
    return leftTime - rightTime;
}

function getPaymentDate(payment) {
    return getLocalDateKey(payment?.checkedDate || payment?.date || payment?.recordedAt);
}

function isPaidByDate(payment, dateKey) {
    const paymentDate = getPaymentDate(payment);
    return String(payment?.status || '').toLowerCase() === 'paid'
        && Boolean(paymentDate)
        && paymentDate <= dateKey;
}

function getScheduleSnapshotAsOf(contract, dateKey) {
    const schedule = contract.paymentSchedule || {};
    const scheduleRows = Array.isArray(schedule.rows) ? schedule.rows : [];
    if (!scheduleRows.length) {
        return {
            lateDays: 0,
            principalAmount: roundMoney(toAmount(
                schedule.totalPrincipal
                ?? schedule.amount
                ?? contract.data?.pawnPrice
                ?? contract.data?.loanAmount,
            )),
            interestAmount: 0,
        };
    }

    const payoffMonths = new Set();
    for (const row of scheduleRows) {
        for (const payment of Array.isArray(row.payments) ? row.payments : []) {
            if (payment.kind !== 'payoff' || !isPaidByDate(payment, dateKey)) continue;
            for (const allocation of Array.isArray(payment.allocations) ? payment.allocations : []) {
                const month = Number(allocation.month);
                if (Number.isFinite(month)) payoffMonths.add(month);
            }
        }
    }

    const snapshot = scheduleRows.reduce((total, row, index) => {
        const principal = Math.max(0, toAmount(row.principal));
        const interest = Math.max(0, toAmount(row.interest));
        if (payoffMonths.has(Number(row.month || index + 1))) return total;

        const payments = Array.isArray(row.payments) ? row.payments : [];
        const baseAmount = principal + interest;
        const paidBase = payments
            .filter((payment) => (
                payment.kind !== 'payoff'
                && payment.kind !== 'penalty'
                && isPaidByDate(payment, dateKey)
            ))
            .reduce((sum, payment) => (
                sum + Math.max(0, toAmount(payment.paymentAmount) - toAmount(payment.penaltyAmount))
            ), 0);
        const hasPaymentHistory = payments.length > 0;
        const legacyPaidDate = getLocalDateKey(row.paidDate);
        const legacyPaidBase = !hasPaymentHistory
            && legacyPaidDate
            && legacyPaidDate <= dateKey
            ? Math.max(0, toAmount(row.customerPaid))
            : 0;
        const appliedBase = Math.min(baseAmount, hasPaymentHistory ? paidBase : legacyPaidBase);
        const paidRatio = baseAmount > 0 ? appliedBase / baseAmount : 0;
        const remainingBase = Math.max(0, baseAmount - appliedBase);
        const dueDate = getLocalDateKey(row.dueDate);
        const daysFromDue = dueDate ? getDayNumber(dateKey) - getDayNumber(dueDate) : null;
        if (remainingBase > 0.005 && daysFromDue !== null && daysFromDue > 0) {
            total.lateDays = Math.max(total.lateDays, daysFromDue);
        }
        total.principalAmount += principal * (1 - paidRatio);
        total.interestAmount += interest * (1 - paidRatio);
        return total;
    }, { lateDays: 0, principalAmount: 0, interestAmount: 0 });

    return {
        lateDays: snapshot.lateDays,
        principalAmount: roundMoney(snapshot.principalAmount),
        interestAmount: roundMoney(snapshot.interestAmount),
    };
}

function getAssetDescription(data = {}) {
    return `System Phone:${data.deviceModel || '—'} ${data.modelNumber || '—'} / ${data.capacity || '—'}`;
}

function getCustomerPhone(data = {}) {
    const candidates = Array.isArray(data.phones)
        ? data.phones
        : [data.phoneNumber || data.phone || data.telephone];
    return candidates
        .map((phone) => (
            phone && typeof phone === 'object'
                ? phone.phone
                : phone
        ))
        .map((phone) => String(phone || '').trim())
        .filter(Boolean)
        .join(', ') || '—';
}

function createEvent(contract, eventType, record, index) {
    const eventDate = getEventDate(record);
    return {
        id: `${contract._id}-${eventType}-${record?._id || record?.createdAt || index}`,
        contract,
        eventType,
        record,
        eventDate,
        eventTime: getEventTimeMinutes(record),
        sourceIndex: index,
    };
}

export function getLostUnlostRows(contracts) {
    const rows = [];

    for (const contract of contracts) {
        const events = [
            ...(Array.isArray(contract.lostModeHistory) ? contract.lostModeHistory : [])
                .map((record, index) => createEvent(contract, 'lost', record, index)),
            ...(Array.isArray(contract.unlostModeHistory) ? contract.unlostModeHistory : [])
                .map((record, index) => createEvent(contract, 'unlost', record, index)),
        ].filter((event) => event.eventDate).sort((left, right) => (
            left.eventDate.localeCompare(right.eventDate)
            || compareEventTimes(left.eventTime, right.eventTime)
            || (left.eventType === right.eventType
                ? left.sourceIndex - right.sourceIndex
                : left.eventType === 'lost' ? -1 : 1)
        ));

        for (const event of events) {
            const data = contract.data || {};
            const scheduleRows = Array.isArray(contract.paymentSchedule?.rows)
                ? contract.paymentSchedule.rows
                : [];
            const snapshot = getScheduleSnapshotAsOf(contract, event.eventDate);
            const storedLateDays = event.record?.lateDays;
            const storedPrincipal = event.record?.principalAmount;
            const storedInterest = event.record?.interestAmount;
            rows.push({
                id: event.id,
                contract,
                eventType: event.eventType,
                eventDate: event.eventDate,
                eventTime: event.eventTime,
                reason: String(event.record?.reason || '').trim(),
                customerName: String(data.nameEn || '').trim() || '—',
                phoneNumber: getCustomerPhone(data),
                assetDescription: getAssetDescription(data),
                pawnDate: getLocalDateKey(contract.disbursement?.date),
                maturityDate: getLocalDateKey(
                    contract.paymentSchedule?.lastDueDate
                        || scheduleRows[scheduleRows.length - 1]?.dueDate,
                ),
                daysLate: storedLateDays !== undefined && storedLateDays !== null && storedLateDays !== ''
                    ? Math.max(0, Number(storedLateDays) || 0)
                    : snapshot.lateDays,
                principalAmount: storedPrincipal !== undefined && storedPrincipal !== null && storedPrincipal !== ''
                    ? toAmount(storedPrincipal)
                    : snapshot.principalAmount,
                interestAmount: storedInterest !== undefined && storedInterest !== null && storedInterest !== ''
                    ? toAmount(storedInterest)
                    : snapshot.interestAmount,
                lostStatus: event.eventType === 'lost' ? 1 : '',
                unlostStatus: event.eventType === 'unlost' ? 1 : '',
            });
        }
    }

    return rows.sort((left, right) => (
        left.eventDate.localeCompare(right.eventDate)
        || compareEventTimes(left.eventTime, right.eventTime)
        || String(right.contract.contractNumber || '').localeCompare(String(left.contract.contractNumber || ''))
        || left.eventType.localeCompare(right.eventType)
    ));
}

export function filterLostUnlostRows(rows, { fromDate, toDate } = {}) {
    return rows.filter((row) => (
        (!fromDate || row.eventDate >= fromDate)
        && (!toDate || row.eventDate <= toDate)
    ));
}

export function summarizeLostUnlostRows(rows) {
    const totals = rows.reduce((summary, row) => {
        const amount = Math.max(0, toAmount(row.principalAmount));
        if (row.eventType === 'lost') {
            summary.lostCount += 1;
            summary.lostAmount += amount;
        } else if (row.eventType === 'unlost') {
            summary.unlostCount += 1;
            summary.unlostAmount += amount;
        }
        summary.daysLateTotal += Math.max(0, toAmount(row.daysLate));
        summary.totalCount += 1;
        return summary;
    }, {
        lostCount: 0,
        lostAmount: 0,
        unlostCount: 0,
        unlostAmount: 0,
        daysLateTotal: 0,
        totalCount: 0,
    });

    return {
        ...totals,
        lostAmount: roundMoney(totals.lostAmount),
        unlostAmount: roundMoney(totals.unlostAmount),
    };
}

