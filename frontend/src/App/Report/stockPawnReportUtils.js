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

function getContractTimestamp(contract) {
    const timestamp = new Date(
        contract.createdAt || contract.registrationDate?.date || contract.registrationDate || 0,
    ).getTime();
    return Number.isFinite(timestamp) ? timestamp : 0;
}

function normalizeIdentityValue(value) {
    return String(value || '').trim().toLocaleLowerCase().replace(/\s+/g, ' ');
}

function getCustomerPhones(contract) {
    const phones = Array.isArray(contract.data?.phones)
        ? contract.data.phones
        : [contract.data?.phones];
    return phones
        .map((phone) => String(phone || '').replace(/\D/g, ''))
        .filter(Boolean);
}

function isSameCustomer(left, right) {
    const leftCustomerId = normalizeIdentityValue(left.data?.customerId);
    const rightCustomerId = normalizeIdentityValue(right.data?.customerId);
    if (leftCustomerId && leftCustomerId === rightCustomerId) return true;

    const leftIdNumber = normalizeIdentityValue(left.data?.idNumber).replace(/[\s-]/g, '');
    const rightIdNumber = normalizeIdentityValue(right.data?.idNumber).replace(/[\s-]/g, '');

    const leftPhones = getCustomerPhones(left);
    const rightPhones = new Set(getCustomerPhones(right));
    const hasMatchingIdNumber = Boolean(leftIdNumber && leftIdNumber === rightIdNumber);
    const hasMatchingPhone = leftPhones.some((phone) => rightPhones.has(phone));
    if (hasMatchingIdNumber || hasMatchingPhone) return true;

    const hasConflictingIdNumbers = Boolean(leftIdNumber && rightIdNumber && leftIdNumber !== rightIdNumber);
    const hasConflictingPhones = leftPhones.length > 0
        && rightPhones.size > 0
        && !hasMatchingPhone;
    if (hasConflictingIdNumbers && hasConflictingPhones) return false;

    return hasSameCustomerName(left, right);
}

function hasSameCustomerName(left, right) {
    const leftNames = [left.data?.nameEn, left.data?.nameKh]
        .map(normalizeIdentityValue)
        .filter(Boolean);
    const rightNames = new Set([right.data?.nameEn, right.data?.nameKh]
        .map(normalizeIdentityValue)
        .filter(Boolean));
    return leftNames.some((name) => rightNames.has(name));
}

function isCompletedRenewContract(contract) {
    return contract.status === 'redeemed'
        && isRenewedContract(contract);
}

function getRenewedContractIds(contracts) {
    const renewedIds = new Set(
        contracts
            .filter(isRenewedContract)
            .map((contract) => String(contract._id)),
    );
    const orderedContracts = [...contracts].sort((left, right) => (
        getContractTimestamp(left) - getContractTimestamp(right)
        || String(left.contractNumber || '').localeCompare(String(right.contractNumber || ''), undefined, {
            numeric: true,
            sensitivity: 'base',
        })
    ));

    const previousRenewContracts = [];
    for (const contract of orderedContracts) {
        if (
            isActivatedReportContract(contract)
            && previousRenewContracts.some((previousContract) => isSameCustomer(previousContract, contract))
        ) {
            renewedIds.add(String(contract._id));
        }
        if (isCompletedRenewContract(contract)) {
            previousRenewContracts.push(contract);
        }
    }

    return renewedIds;
}

export function getStockPawnRows(contracts) {
    const renewedIds = getRenewedContractIds(contracts);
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
                isRenewed: renewedIds.has(String(contract._id)),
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
