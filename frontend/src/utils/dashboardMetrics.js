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
    const match = text.match(/^(\d{4}-\d{2}-\d{2})$/);
    if (match) return match[1];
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
    const parsed = Number(value);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
};

const roundMoney = (value) => Math.round((Number(value || 0) + Number.EPSILON) * 100) / 100;

function getPaymentBreakdown(payment, currentRow, scheduleRows) {
    if (payment.kind === 'penalty') {
        return { principal: 0, interest: 0 };
    }

    if (payment.kind === 'payoff') {
        const allocations = Array.isArray(payment.allocations) ? payment.allocations : [];
        if (allocations.length) {
            let principalTotal = 0;
            let interestTotal = 0;
            allocations.forEach((allocation) => {
                const targetMonth = Number(allocation.month);
                const targetRow = scheduleRows.find((r, idx) => Number(r.month || idx + 1) === targetMonth);
                if (!targetRow) return;
                const rowPrincipal = amount(targetRow.principal);
                const rowInterest = amount(targetRow.interest);
                const rowBaseDue = rowPrincipal + rowInterest;
                const allocated = amount(allocation.amount);
                if (rowBaseDue <= 0) return;
                const ratio = Math.min(allocated, rowBaseDue) / rowBaseDue;
                principalTotal += rowPrincipal * ratio;
                interestTotal += rowInterest * ratio;
            });
            return {
                principal: roundMoney(principalTotal),
                interest: roundMoney(interestTotal),
            };
        }
    }

    const rowPrincipal = amount(currentRow.principal);
    const rowInterest = amount(currentRow.interest);
    const rowBaseDue = rowPrincipal + rowInterest;
    if (rowBaseDue <= 0) return { principal: 0, interest: 0 };

    const paymentTotal = amount(payment.paymentAmount);
    const paymentPenalty = amount(payment.penaltyAmount);
    const basePaid = Math.max(0, Math.min(paymentTotal - paymentPenalty, rowBaseDue));
    const ratio = basePaid / rowBaseDue;
    return {
        principal: roundMoney(rowPrincipal * ratio),
        interest: roundMoney(rowInterest * ratio),
    };
}

function makeContractSummary(contract) {
    const schedule = contract.paymentSchedule;
    const data = contract.data || {};
    const principal = amount(schedule.totalPrincipal ?? schedule.amount);
    const rows = Array.isArray(schedule.rows) ? schedule.rows : [];
    return {
        id: String(contract._id || contract.id || ''),
        contractNumber: contract.contractNumber || data.customerId || '—',
        customerId: data.customerId || '',
        customerNameEn: data.nameEn || '',
        customerNameKh: data.nameKh || '',
        brand: data.brand || '',
        subBrand: data.subBrand || '',
        finalizedAt: getDateOnly(schedule.finalizedAt),
        principal,
        interest: amount(schedule.totalInterest),
        totalPayment: amount(schedule.totalPayment) || principal + amount(schedule.totalInterest),
        scheduleRows: rows,
        dailyPenaltyAmount: amount(contract.dailyPenaltyAmount ?? 1)
    };
}

export function buildDashboardMetrics(contracts, range, today) {
    const allContracts = Array.isArray(contracts) ? contracts : [];
    const lostModeDeviceCount = allContracts.filter((contract) => {
        const data = contract.data || {};
        return Boolean(data.deviceModel || data.serialNumber)
            && ['LostMode', 'Lost Mode'].includes(data.lostMode);
    }).length;
    const finalized = allContracts
        .filter((contract) => contract.paymentSchedule?.finalizedAt)
        .map((contract) => ({ ...makeContractSummary(contract), source: contract }));
    const disbursedContracts = finalized.filter((contract) => isDateInRange(contract.finalizedAt, range));
    const dueRows = [];
    const paidPayments = [];

    finalized.forEach((contract) => {
        const dailyPenalty = contract.dailyPenaltyAmount;
        const payoffCoveredMonths = new Set();
        let hasConfirmedPayoffWithoutAllocations = false;
        contract.scheduleRows.forEach((scheduleRow) => {
            (Array.isArray(scheduleRow.payments) ? scheduleRow.payments : []).forEach((payment) => {
                if (payment.kind === 'payoff' && payment.status === 'Paid') {
                    if (Array.isArray(payment.allocations) && payment.allocations.length) {
                        payment.allocations.forEach((allocation) => {
                            payoffCoveredMonths.add(Number(allocation.month));
                        });
                    } else {
                        hasConfirmedPayoffWithoutAllocations = true;
                    }
                }
            });
        });

        contract.scheduleRows.forEach((row, rowIndex) => {
            const principal = amount(row.principal);
            const interest = amount(row.interest);
            const baseDue = principal + interest;
            const customerPaid = amount(row.customerPaid);
            const dueDate = getDateOnly(row.dueDate);
            const dueDay = dateNumber(dueDate);
            const todayDay = dateNumber(today);
            const lateDays = customerPaid < baseDue && dueDay !== null && todayDay !== null
                ? Math.max(0, todayDay - dueDay)
                : 0;
            const penaltyDays = customerPaid < baseDue
                ? Math.max(amount(row.penaltyDays), lateDays - amount(row.penaltyWaivedDays))
                : 0;
            const penalty = penaltyDays * dailyPenalty;
            const totalDue = baseDue + penalty;
            const remaining = Math.max(0, totalDue - customerPaid);
            const paidBase = Math.min(customerPaid, baseDue);
            const paidInterest = baseDue > 0 ? interest * paidBase / baseDue : 0;
            const rowRecord = {
                id: `${contract.id}-${row.month || rowIndex + 1}`,
                contractId: contract.id,
                contractNumber: contract.contractNumber,
                customerId: contract.customerId,
                customerNameEn: contract.customerNameEn,
                customerNameKh: contract.customerNameKh,
                brand: contract.brand,
                subBrand: contract.subBrand,
                dueDate,
                principal,
                interest,
                penalty,
                totalDue,
                paid: customerPaid,
                remaining,
                paidInterest,
                status: remaining <= 0.005 ? 'paid' : lateDays > 0 ? 'overdue' : 'due'
            };
            if (isDateInRange(dueDate, range)) dueRows.push(rowRecord);

            const payments = Array.isArray(row.payments) ? row.payments : [];
            const confirmedPayments = payments.filter((payment) => payment.status === 'Paid');
            confirmedPayments.forEach((payment, paymentIndex) => {
                const paymentDate = getDateOnly(payment.date || payment.paidDate || payment.checkedAt);
                if (!isDateInRange(paymentDate, range)) return;
                const breakdown = getPaymentBreakdown(payment, row, contract.scheduleRows);
                paidPayments.push({
                    id: `${rowRecord.id}-payment-${payment.paymentId || paymentIndex}`,
                    contractId: contract.id,
                    contractNumber: contract.contractNumber,
                    customerId: contract.customerId,
                    customerNameEn: contract.customerNameEn,
                    customerNameKh: contract.customerNameKh,
                    brand: contract.brand,
                    subBrand: contract.subBrand,
                    date: paymentDate,
                    principal: breakdown.principal,
                    interest: breakdown.interest,
                    amount: amount(payment.paymentAmount),
                    penalty: payment.kind === 'penalty' ? amount(payment.paymentAmount) : amount(payment.penaltyAmount),
                    kind: payment.kind || 'installment'
                });
            });

            const monthNumber = Number(row.month || rowIndex + 1);
            const isCoveredByPayoff = payoffCoveredMonths.has(monthNumber) || hasConfirmedPayoffWithoutAllocations;
            if (payments.length === 0 && customerPaid > 0 && !isCoveredByPayoff) {
                const paymentDate = getDateOnly(row.paidDate || dueDate);
                if (isDateInRange(paymentDate, range)) {
                    const legacyBasePaid = Math.min(customerPaid, baseDue);
                    const legacyRatio = baseDue > 0 ? legacyBasePaid / baseDue : 0;
                    paidPayments.push({
                        id: `${rowRecord.id}-legacy-payment`,
                        contractId: contract.id,
                        contractNumber: contract.contractNumber,
                        customerId: contract.customerId,
                        customerNameEn: contract.customerNameEn,
                        customerNameKh: contract.customerNameKh,
                        brand: contract.brand,
                        subBrand: contract.subBrand,
                        date: paymentDate,
                        principal: roundMoney(principal * legacyRatio),
                        interest: roundMoney(interest * legacyRatio),
                        amount: customerPaid,
                        penalty: 0,
                        kind: 'installment'
                    });
                }
            }
        });
    });

    const principalDetails = disbursedContracts.map(({ source, scheduleRows, dailyPenaltyAmount, ...record }) => record);
    const scheduledPrincipal = dueRows.reduce((total, row) => total + row.principal, 0);
    const scheduledInterest = dueRows.reduce((total, row) => total + row.interest, 0);
    const scheduledPenalty = dueRows.reduce((total, row) => total + row.penalty, 0);
    const collected = paidPayments.reduce((total, payment) => total + payment.amount, 0);
    const collectedPenalty = paidPayments.reduce((total, payment) => total + payment.penalty, 0);
    const outstanding = dueRows.reduce((total, row) => total + row.remaining, 0);
    const interestCollected = dueRows.reduce((total, row) => total + row.paidInterest, 0);
    const interestOutstanding = dueRows.reduce((total, row) => total + Math.max(0, row.interest - row.paidInterest), 0);

    const statusContracts = allContracts.filter((contract) => isDateInRange(contract.createdAt, range));
    const statusGroups = [
        { id: 'active', label: 'activated', statuses: ['activated'], color: 'green' },
        { id: 'application', label: 'application', statuses: ['applicant'], color: 'blue' },
        { id: 'approval', label: 'approval', statuses: ['ceo_pending', 'ceo_approved', 'device_enroled'], color: 'cyan' },
        { id: 'schedule', label: 'schedule', statuses: ['pending_schedule'], color: 'purple' },
        { id: 'redeemed', label: 'redeemed', statuses: ['pending_redeem', 'pending_unenrole', 'redeemed'], color: 'green' },
        { id: 'closed', label: 'closed', statuses: ['terminated', 'rejected', 'cancelled', 'failed_enrole'], color: 'red' }
    ].map((group) => {
        const count = statusContracts.filter((contract) => group.statuses.includes(contract.status)).length;
        return { ...group, count, percent: statusContracts.length ? count / statusContracts.length * 100 : 0 };
    });

    const paidDates = paidPayments.map((payment) => payment.date).filter(Boolean);
    const eventDates = [...disbursedContracts.map((contract) => contract.finalizedAt), ...paidDates].filter(Boolean).sort();
    const chartStart = range.isAll ? eventDates[0] : range.start;
    const chartEnd = range.isAll ? (eventDates[eventDates.length - 1] || today) : range.end;
    const spanDays = chartStart && chartEnd ? (dateNumber(chartEnd) - dateNumber(chartStart) + 1) : 0;
    const granularity = range.isAll || spanDays > 180 ? 'month' : 'day';
    const chart = [];

    if (chartStart && chartEnd && spanDays > 0) {
        if (granularity === 'month') {
            let cursor = `${chartStart.slice(0, 7)}-01`;
            const lastMonth = chartEnd.slice(0, 7);
            while (cursor.slice(0, 7) <= lastMonth) {
                chart.push({ date: cursor.slice(0, 7), disbursed: 0, collected: 0, customers: 0 });
                const [year, month] = cursor.slice(0, 7).split('-').map(Number);
                cursor = addDays(cursor, new Date(Date.UTC(year, month, 0)).getUTCDate());
            }
        } else {
            for (let cursor = chartStart; cursor <= chartEnd; cursor = addDays(cursor, 1)) {
                chart.push({ date: cursor, disbursed: 0, collected: 0, customers: 0 });
            }
        }
    }

    const chartByDate = new Map(chart.map((point) => [point.date, point]));
    disbursedContracts.forEach((contract) => {
        const key = granularity === 'month' ? contract.finalizedAt.slice(0, 7) : contract.finalizedAt;
        const point = chartByDate.get(key);
        if (point) {
            point.disbursed += contract.principal;
            point.customers += 1;
        }
    });
    paidPayments.forEach((payment) => {
        const key = granularity === 'month' ? payment.date.slice(0, 7) : payment.date;
        const point = chartByDate.get(key);
        if (point) point.collected += payment.amount;
    });

    return {
        summary: {
            principal: disbursedContracts.reduce((total, contract) => total + contract.principal, 0),
            interest: scheduledInterest,
            scheduledPrincipal,
            scheduledInterest,
            scheduledPenalty,
            totalScheduled: scheduledPrincipal + scheduledInterest + scheduledPenalty,
            collected,
            collectedPenalty,
            outstanding,
            interestCollected,
            interestOutstanding,
            contractCount: disbursedContracts.length,
            paymentCount: paidPayments.length,
            lostModeDeviceCount
        },
        chart,
        granularity,
        detailRows: {
            principal: principalDetails,
            interest: dueRows.filter((row) => row.interest > 0),
            totalScheduled: dueRows,
            collected: paidPayments,
            outstanding: dueRows.filter((row) => row.remaining > 0.005)
        },
        statusGroups,
        statusCount: statusContracts.length
    };
}
