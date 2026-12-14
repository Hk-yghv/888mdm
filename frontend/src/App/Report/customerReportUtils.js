import { getLocalDateKey } from './activatedReportUtils.js';

const ACTIVE_CONTRACT_STATUSES = new Set([
    'activated',
]);
const REDEEM_CONTRACT_STATUSES = new Set([
    'pending_redeem',
    'pending_unenrole',
    'redeemed',
]);
const CYCLE_STATUSES = new Set([...ACTIVE_CONTRACT_STATUSES, ...REDEEM_CONTRACT_STATUSES]);
const LOST_PHONE_STATUSES = new Set(['lostmode', 'lost mode', 'lostphone', 'lost phone']);

function getCustomerId(contract) {
    return String(contract?.data?.customerId || '').trim();
}

function getContractDate(contract) {
    const registrationDate = contract?.registrationDate;
    const registrationValue = registrationDate && typeof registrationDate === 'object'
        ? registrationDate.date
        : registrationDate;
    return getLocalDateKey(registrationValue) || getLocalDateKey(contract?.createdAt);
}

function getContractTimestamp(contract) {
    const timestamp = new Date(contract?.createdAt || contract?.registrationDate?.date || 0).getTime();
    return Number.isNaN(timestamp) ? 0 : timestamp;
}

function hasDevice(contract) {
    const data = contract?.data || {};
    return Boolean(data.deviceModel || data.serialNumber || data.imei);
}

function isLostPhone(contract) {
    const lostMode = String(contract?.data?.lostMode || '').trim().toLocaleLowerCase();
    return LOST_PHONE_STATUSES.has(lostMode);
}

function hasStatus(contracts, statuses) {
    return contracts.some((contract) => statuses.has(contract.status));
}

export function getCustomerAge(dateOfBirth, today = new Date()) {
    const value = String(dateOfBirth || '').trim();
    const dayFirstMatch = value.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/);
    const yearFirstMatch = value.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
    const match = dayFirstMatch
        ? [null, dayFirstMatch[3], dayFirstMatch[2], dayFirstMatch[1]]
        : yearFirstMatch;
    if (!match) return null;

    const [, yearText, monthText, dayText] = match;
    const year = Number(yearText);
    const month = Number(monthText);
    const day = Number(dayText);
    const birthDate = new Date(year, month - 1, day);
    if (birthDate.getFullYear() !== year || birthDate.getMonth() !== month - 1 || birthDate.getDate() !== day) {
        return null;
    }
    if (
        year > today.getFullYear()
        || (year === today.getFullYear() && month > today.getMonth() + 1)
        || (year === today.getFullYear() && month === today.getMonth() + 1 && day > today.getDate())
    ) {
        return null;
    }

    let age = today.getFullYear() - year;
    if (today.getMonth() + 1 < month || (today.getMonth() + 1 === month && today.getDate() < day)) age -= 1;
    return age;
}

function getLatestContract(contracts) {
    const cycleContracts = contracts.filter((contract) => CYCLE_STATUSES.has(contract.status));
    return cycleContracts[cycleContracts.length - 1] || contracts[contracts.length - 1];
}

export function getCustomerSubBrandKey(contract) {
    const data = contract?.data || {};
    const id = String(data.subBrandId?._id || data.subBrandId || '').trim();
    if (id) return `id:${id}`;
    const name = String(data.subBrand || '').trim().toLocaleLowerCase();
    return name ? `name:${name}` : 'unassigned';
}

export function groupCustomerContracts(contracts) {
    const groups = new Map();
    const contractsByCustomerId = new Map();
    contracts.forEach((contract) => {
        const customerId = getCustomerId(contract).toLocaleLowerCase();
        if (!customerId) return;
        const history = contractsByCustomerId.get(customerId) || [];
        history.push(contract);
        contractsByCustomerId.set(customerId, history);
    });

    contracts.filter((contract) => contract.status !== 'terminated').forEach((contract) => {
        const customerId = getCustomerId(contract);
        const key = customerId
            ? `id:${customerId.toLocaleLowerCase()}`
            : `contract:${String(contract._id || contract.contractNumber || groups.size)}`;
        const group = groups.get(key) || { key, contracts: [] };
        group.contracts.push(contract);
        groups.set(key, group);
    });

    return [...groups.values()].map((group) => {
        const orderedContracts = [...group.contracts].sort((left, right) => (
            getContractTimestamp(left) - getContractTimestamp(right)
            || String(left._id || '').localeCompare(String(right._id || ''))
        ));
        const cycleContracts = orderedContracts.filter((contract) => CYCLE_STATUSES.has(contract.status));
        const firstContract = cycleContracts[0] || orderedContracts[0];
        return {
            ...group,
            contracts: orderedContracts,
            cycle: cycleContracts.length,
            isOldCustomer: (contractsByCustomerId.get(getCustomerId(orderedContracts[0]).toLocaleLowerCase())
                || orderedContracts).length > 1,
            customerDate: getContractDate(firstContract),
            latestContract: getLatestContract(orderedContracts),
        };
    });
}

export function getFirstCycleCustomerGroups(contracts) {
    const groups = new Map();
    contracts.filter((contract) => contract.status !== 'terminated').forEach((contract) => {
        const customerId = getCustomerId(contract).toLocaleLowerCase();
        const customerKey = customerId
            ? `id:${customerId}`
            : `contract:${String(contract._id || contract.contractNumber || groups.size)}`;
        const data = contract.data || {};
        const brandId = String(data.brandId?._id || data.brandId || '').trim();
        const brandName = String(data.brand || '').trim().toLocaleLowerCase();
        const brandKey = brandId
            ? `id:${brandId.toLocaleLowerCase()}`
            : brandName
                ? `name:${brandName}`
                : 'unassigned';
        const key = `${customerKey}|brand:${brandKey}`;
        const group = groups.get(key) || { key, contracts: [] };
        group.contracts.push(contract);
        groups.set(key, group);
    });

    return [...groups.values()].flatMap((group) => {
        const orderedContracts = [...group.contracts].sort((left, right) => (
            getContractTimestamp(left) - getContractTimestamp(right)
            || String(left._id || '').localeCompare(String(right._id || ''))
        ));
        const cycle = orderedContracts.filter((contract) => CYCLE_STATUSES.has(contract.status)).length;
        if (cycle !== 1) return [];
        return [{
            ...group,
            contracts: orderedContracts,
            cycle,
            latestContract: getLatestContract(orderedContracts),
        }];
    });
}

export function filterCustomerGroupsBySubBrand(groups, subBrand) {
    if (!subBrand) return groups;
    return groups.flatMap((group) => {
        const contracts = group.contracts.filter((contract) => getCustomerSubBrandKey(contract) === subBrand);
        if (!contracts.length) return [];
        return [{
            ...group,
            contracts,
            latestContract: getLatestContract(contracts),
        }];
    });
}

export function filterCustomerGroups(groups, { type = 'all', fromDate = '', toDate = '' } = {}) {
    return groups.filter((group) => {
        if (type === 'new' && group.isOldCustomer) return false;
        if (type === 'old' && !group.isOldCustomer) return false;
        if (fromDate && (!group.customerDate || group.customerDate < fromDate)) return false;
        if (toDate && (!group.customerDate || group.customerDate > toDate)) return false;
        return true;
    });
}

export function filterCustomerGroupsBySearch(groups, search) {
    const query = String(search || '').trim().toLocaleLowerCase();
    if (!query) return groups;
    return groups.filter((group) => group.contracts.some((contract) => {
        const data = contract.data || {};
        return [
            contract.contractNumber,
            data.customerId,
            data.idNumber,
            data.nameEn,
            data.nameKh,
        ].some((value) => String(value ?? '').toLocaleLowerCase().includes(query));
    }));
}

export function summarizeCustomerGroups(groups) {
    return groups.reduce((summary, group) => {
        const customerContracts = group.contracts;
        if (group.isOldCustomer) summary.oldCustomers += 1;
        else summary.newCustomers += 1;
        if (hasStatus(customerContracts, ACTIVE_CONTRACT_STATUSES)) summary.activeCustomers += 1;
        if (hasStatus(customerContracts, REDEEM_CONTRACT_STATUSES)) summary.redeemCustomers += 1;
        summary.redeemDevicesNotUnenroled += customerContracts.filter((contract) => (
            contract.status === 'pending_unenrole'
            && hasDevice(contract)
            && String(contract.deviceStatus || 'Unenrole').toLocaleLowerCase() !== 'unenrole'
        )).length;
        if (customerContracts.some((contract) => (
            ACTIVE_CONTRACT_STATUSES.has(contract.status)
            && isLostPhone(contract)
        ))) {
            summary.lostCustomers += 1;
        }
        return summary;
    }, {
        totalCustomers: groups.length,
        newCustomers: 0,
        oldCustomers: 0,
        activeCustomers: 0,
        redeemCustomers: 0,
        redeemDevicesNotUnenroled: 0,
        lostCustomers: 0,
    });
}

export function summarizeCustomerGroupsBySubBrand(contracts, selectedSubBrand = '') {
    const subBrands = new Map();
    groupCustomerContracts(contracts).forEach((customer) => {
        const contractsBySubBrand = new Map();
        customer.contracts.forEach((contract) => {
            const key = getCustomerSubBrandKey(contract);
            if (selectedSubBrand && key !== selectedSubBrand) return;
            const subBrand = subBrands.get(key) || {
                key,
                label: contract.data?.subBrand || 'Unassigned',
                customers: [],
            };
            const scopedContracts = contractsBySubBrand.get(key) || [];
            scopedContracts.push(contract);
            contractsBySubBrand.set(key, scopedContracts);
            subBrands.set(key, subBrand);
        });

        contractsBySubBrand.forEach((scopedContracts, key) => {
            const subBrand = subBrands.get(key);
            subBrand.customers.push({
                ...customer,
                contracts: scopedContracts,
                latestContract: getLatestContract(scopedContracts),
            });
        });
    });

    return [...subBrands.values()]
        .map(({ key, label, customers }) => ({
            key,
            label,
            ...summarizeCustomerGroups(customers),
        }))
        .sort((left, right) => left.label.localeCompare(right.label));
}
