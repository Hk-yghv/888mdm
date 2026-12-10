import { getLocalDateKey, isActivatedReportContract } from './activatedReportUtils.js';

const toAmount = (value) => {
    const text = String(value ?? '').replace(/[$,\s]/g, '');
    if (!text) return null;
    const amount = Number(text);
    return Number.isFinite(amount) ? amount : null;
};

const toRate = (value) => {
    const text = String(value ?? '').replace('%', '').trim();
    if (!text) return null;
    const rate = Number(text);
    return Number.isFinite(rate) ? rate : null;
};

const isRenewedContract = (contract) => (
    [contract.redemption?.type, contract.redemption?.status]
        .some((value) => String(value || '').trim().toLowerCase() === 'renew')
);

export function getStockPawnRows(contracts) {
    return contracts
        .filter(isActivatedReportContract)
        .map((contract) => {
            const data = contract.data || {};
            const schedule = contract.paymentSchedule || {};
            const scheduleRows = Array.isArray(schedule.rows) ? schedule.rows : [];
            const pawnDate = getLocalDateKey(contract.disbursement?.date);
            const maturityDate = getLocalDateKey(
                schedule.lastDueDate || scheduleRows[scheduleRows.length - 1]?.dueDate,
            );
            return {
                id: String(contract._id),
                contract,
                customerName: String(data.nameEn || '').trim() || '—',
                pawnDate,
                maturityDate,
                serviceRate: toRate(schedule.principalInstallmentRate ?? data.principal),
                interestRate: toRate(schedule.interestRate ?? data.interestRate),
                pawnPrice: toAmount(data.pawnPrice),
                term: String(data.term || data.termPeriods || schedule.termPeriods || schedule.termMonths || '').trim() || '—',
                isRenewed: isRenewedContract(contract),
            };
        })
        .sort((left, right) => (
            String(left.contract.contractNumber || '').localeCompare(
                String(right.contract.contractNumber || ''),
                undefined,
                { numeric: true, sensitivity: 'base' },
            )
            || left.pawnDate.localeCompare(right.pawnDate)
        ));
}

export function filterStockPawnRows(rows, { fromDate, toDate } = {}) {
    return rows.filter((row) => {
        if (fromDate && (!row.pawnDate || row.pawnDate < fromDate)) return false;
        if (toDate && (!row.pawnDate || row.pawnDate > toDate)) return false;
        return true;
    });
}

export function summarizeStockPawnRows(rows) {
    return rows.reduce((summary, row) => {
        const category = row.isRenewed ? 'renewed' : 'new';
        summary[`${category}Count`] += 1;
        summary[`${category}PawnPrice`] += row.pawnPrice || 0;
        summary.totalCount += 1;
        summary.totalPawnPrice += row.pawnPrice || 0;
        return summary;
    }, {
        newCount: 0,
        newPawnPrice: 0,
        renewedCount: 0,
        renewedPawnPrice: 0,
        totalCount: 0,
        totalPawnPrice: 0,
    });
}
