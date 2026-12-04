import { getCambodiaDate } from '../../utils/dashboardMetrics.js';

const REDEEM_STATUSES = new Set(['pending_redeem', 'pending_unenrole', 'redeemed']);
const ACTIVATED_STATUSES = new Set(['activated', ...REDEEM_STATUSES]);

export function isActivatedReportContract(contract) {
    return ACTIVATED_STATUSES.has(contract?.status)
        && Boolean(contract?.paymentSchedule?.finalizedAt);
}

export function getActivatedSubBrandKey(contract) {
    const data = contract?.data || {};
    const id = String(data.subBrandId?._id || data.subBrandId || '').trim();
    if (id) return `id:${id}`;
    const name = String(data.subBrand || '').trim().toLocaleLowerCase();
    return name ? `name:${name}` : 'unassigned';
}

export function getLocalDateKey(value) {
    if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)) return value;
    if (typeof value === 'string') {
        const dayFirstMatch = value.trim().match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})(?:\s|$)/);
        if (dayFirstMatch) {
            const [, dayText, monthText, yearText] = dayFirstMatch;
            const day = Number(dayText);
            const month = Number(monthText);
            const year = Number(yearText);
            const date = new Date(year, month - 1, day);
            if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) return '';
            return `${yearText}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
        }
    }
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return '';
    return getCambodiaDate(date);
}

export function getLastSevenDaysRange(now = new Date()) {
    const toDate = getLocalDateKey(now);
    if (!toDate) return { fromDate: '', toDate: '', start: null, end: null };
    const [year, month, day] = toDate.split('-').map(Number);
    const fromDate = new Date(Date.UTC(year, month - 1, day - 6)).toISOString().slice(0, 10);
    const [startYear, startMonth, startDay] = fromDate.split('-').map(Number);
    return {
        fromDate,
        toDate,
        start: new Date(startYear, startMonth - 1, startDay, 12),
        end: new Date(year, month - 1, day, 12),
    };
}

export function filterActivatedContracts(contracts, {
    fromDate,
    toDate,
    status,
    subBrand,
    requestedTerm,
} = {}) {
    return contracts.filter((contract) => {
        if (!isActivatedReportContract(contract)) return false;
        if (status === 'activated' && !ACTIVATED_STATUSES.has(contract.status)) return false;
        if (status === 'redeemed' && !REDEEM_STATUSES.has(contract.status)) return false;
        if (subBrand && getActivatedSubBrandKey(contract) !== subBrand) return false;
        if (requestedTerm && getRequestedTerm(contract) !== requestedTerm) return false;

        if (fromDate || toDate) {
            const activationDate = getLocalDateKey(contract.paymentSchedule.finalizedAt);
            if (!activationDate || (fromDate && activationDate < fromDate) || (toDate && activationDate > toDate)) {
                return false;
            }
        }
        return true;
    });
}

function getRequestedLoanAmount(contract) {
    const value = contract?.data?.pawnPrice ?? contract?.data?.loanAmount ?? contract?.paymentSchedule?.amount;
    const amount = Number(String(value ?? '').replace(/[$,\s]/g, ''));
    return Number.isFinite(amount) ? amount : 0;
}

export function getRequestedTerm(contract) {
    const data = contract?.data || {};
    return String(data.term || data.termPeriods || contract?.paymentSchedule?.termMonths || '—');
}

export function getRequestedTerms(contracts) {
    return [...new Set(contracts
        .filter(isActivatedReportContract)
        .map(getRequestedTerm))]
        .sort((left, right) => {
            if (left === '—') return right === '—' ? 0 : 1;
            if (right === '—') return -1;
            return left.localeCompare(right, undefined, { numeric: true, sensitivity: 'base' });
        });
}

function getActivatedMonth(contract) {
    const dateKey = getLocalDateKey(contract?.paymentSchedule?.finalizedAt);
    return dateKey ? dateKey.slice(0, 7) : 'Unknown';
}

export function summarizeActivatedContracts(contracts) {
    const groups = new Map();
    let activatedCount = 0;
    let redeemCount = 0;
    let totalLoanAmount = 0;

    for (const contract of contracts) {
        const isRedeem = REDEEM_STATUSES.has(contract.status);
        const data = contract.data || {};
        const subBrand = String(data.subBrand || '—');
        const subBrandKey = getActivatedSubBrandKey(contract);
        const term = getRequestedTerm(contract);
        const month = getActivatedMonth(contract);
        const amount = getRequestedLoanAmount(contract);
        const key = `${month}::${subBrandKey}::${term}`;
        let group = groups.get(key);
        if (!group) {
            group = { key, month, subBrand, subBrandKey, term, contracts: 0, activated: 0, redeemed: 0, loanAmount: 0 };
            groups.set(key, group);
        }

        group.contracts += 1;
        group.loanAmount += amount;
        totalLoanAmount += amount;
        if (isRedeem) {
            group.redeemed += 1;
            redeemCount += 1;
        } else {
            group.activated += 1;
            activatedCount += 1;
        }
    }

    const rows = [...groups.values()].sort((left, right) => (
        left.month.localeCompare(right.month)
        || left.subBrand.localeCompare(right.subBrand)
        || left.subBrandKey.localeCompare(right.subBrandKey)
        || left.term.localeCompare(right.term, undefined, { numeric: true })
    ));
    const monthGroups = [];
    for (const row of rows) {
        let monthGroup = monthGroups[monthGroups.length - 1];
        if (!monthGroup || monthGroup.month !== row.month) {
            monthGroup = { key: row.month, month: row.month, subBrands: [] };
            monthGroups.push(monthGroup);
        }
        let subBrandGroup = monthGroup.subBrands[monthGroup.subBrands.length - 1];
        if (!subBrandGroup || subBrandGroup.key !== row.subBrandKey) {
            subBrandGroup = { key: row.subBrandKey, subBrand: row.subBrand, terms: [] };
            monthGroup.subBrands.push(subBrandGroup);
        }
        subBrandGroup.terms.push(row);
    }

    return {
        totalCount: contracts.length,
        activatedCount,
        redeemCount,
        totalLoanAmount,
        rows,
        monthGroups,
    };
}
