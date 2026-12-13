function isRenewalMarkedContract(contract) {
    return [contract.redemption?.type, contract.redemption?.status]
        .some((value) => String(value || '').trim().toLowerCase() === 'renew');
}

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

function hasSameCustomerName(left, right) {
    const leftNames = [left.data?.nameEn, left.data?.nameKh]
        .map(normalizeIdentityValue)
        .filter(Boolean);
    const rightNames = new Set([right.data?.nameEn, right.data?.nameKh]
        .map(normalizeIdentityValue)
        .filter(Boolean));
    return leftNames.some((name) => rightNames.has(name));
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

function isCompletedRenewContract(contract) {
    return contract.status === 'redeemed'
        && isRenewalMarkedContract(contract);
}

export function getRenewedContractIds(
    contracts,
    isEligibleContract,
    { includeRenewalMarkedContracts = true } = {},
) {
    const renewedIds = new Set(includeRenewalMarkedContracts
        ? contracts
            .filter(isRenewalMarkedContract)
            .map((contract) => String(contract._id || contract.id))
        : []);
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
            isEligibleContract(contract)
            && previousRenewContracts.some((previousContract) => isSameCustomer(previousContract, contract))
        ) {
            renewedIds.add(String(contract._id || contract.id));
        }
        if (isCompletedRenewContract(contract)) previousRenewContracts.push(contract);
    }

    return renewedIds;
}

export { isRenewalMarkedContract };
