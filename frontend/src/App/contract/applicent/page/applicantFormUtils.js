export function normalizeHistoryServiceEntries(value) {
    const entries = Array.isArray(value) ? value : typeof value === 'string' && value.trim() ? [value.trim()] : [];
    const normalized = entries.flatMap((entry, index) => {
        if (typeof entry === 'string') {
            return [{
                settingId: `legacy-${index}`,
                name: entry,
                status: '',
                description: '',
                legacy: true,
            }];
        }
        if (!entry || typeof entry !== 'object' || Array.isArray(entry)) return [];
        return [{
            settingId: String(entry.settingId || entry._id || (entry.name ? `saved-${index}` : '')),
            ...(entry.statusSettingId ? { statusSettingId: String(entry.statusSettingId) } : {}),
            name: String(entry.name || ''),
            status: String(entry.status || ''),
            description: String(entry.description || ''),
            legacy: Boolean(entry.legacy),
        }];
    });
    return normalized.length
        ? normalized
        : [{ settingId: '', name: '', status: '', description: '', legacy: false }];
}

export function getHistoryServiceEntriesForSave(value) {
    return (Array.isArray(value) ? value : [])
        .filter((entry) => entry?.settingId && entry.name)
        .map((entry) => ({
            settingId: entry.settingId,
            ...(entry.statusSettingId ? { statusSettingId: entry.statusSettingId } : {}),
            name: entry.name,
            status: entry.status || '',
            description: entry.description || '',
            ...(entry.legacy ? { legacy: true } : {}),
        }));
}

const normalizeHistoryServiceValue = (value) => String(value || '').trim().toLocaleLowerCase();

export function getAvailableHistoryServiceNameOptions(historyServices, entries, rowIndex) {
    const entry = entries[rowIndex];
    const currentName = normalizeHistoryServiceValue(entry.name);
    const selectedNamesByOtherRows = new Set(entries
        .filter((_, index) => index !== rowIndex)
        .map((selected) => normalizeHistoryServiceValue(selected.name))
        .filter(Boolean));
    const optionsByName = new Map();
    historyServices.forEach((setting) => {
        const name = normalizeHistoryServiceValue(setting.name);
        if (!name || (name !== currentName && selectedNamesByOtherRows.has(name))) return;
        if (!optionsByName.has(name)) optionsByName.set(name, { value: name, label: setting.name });
    });
    if (currentName && !optionsByName.has(currentName)) {
        optionsByName.set(currentName, {
            value: currentName,
            label: entry.legacy ? `${entry.name} (saved note)` : `${entry.name} (saved)`,
        });
    }
    return [...optionsByName.values()];
}

export function getHistoryServiceStatusOptions(historyServices, entries, rowIndex, historyServiceStatuses = []) {
    const entry = entries[rowIndex];
    const name = normalizeHistoryServiceValue(entry.name);
    const optionsByStatus = new Map();
    (Array.isArray(historyServiceStatuses) ? historyServiceStatuses : []).forEach((setting) => {
        const status = normalizeHistoryServiceValue(setting.name);
        if (status && !optionsByStatus.has(status)) {
            optionsByStatus.set(status, { value: status, label: setting.name });
        }
    });
    (Array.isArray(historyServices) ? historyServices : [])
        .filter((setting) => normalizeHistoryServiceValue(setting.name) === name)
        .forEach((setting) => {
            const status = normalizeHistoryServiceValue(setting.status);
            if (status && !optionsByStatus.has(status)) {
                optionsByStatus.set(status, { value: status, label: setting.status });
            }
        });
    const selectedStatus = normalizeHistoryServiceValue(entry.status);
    if (selectedStatus && !optionsByStatus.has(selectedStatus)) {
        optionsByStatus.set(selectedStatus, { value: selectedStatus, label: `${entry.status} (saved)` });
    }
    return [...optionsByStatus.values()];
}

export function hasIncompleteHistoryServiceEntries(value) {
    return (Array.isArray(value) ? value : []).some((entry) => (
        entry.name && !entry.status && !entry.legacy
    ));
}

function getCardDateKey(value) {
    const date = String(value || '').trim();
    const yearFirst = date.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    const dayFirst = date.match(/^(\d{2})-(\d{2})-(\d{4})$/);
    if (!yearFirst && !dayFirst) return '';
    const [year, month, day] = yearFirst
        ? yearFirst.slice(1).map(Number)
        : [dayFirst[3], dayFirst[2], dayFirst[1]].map(Number);
    const parsed = new Date(year, month - 1, day);
    if (parsed.getFullYear() !== year || parsed.getMonth() !== month - 1 || parsed.getDate() !== day) return '';
    return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

export function hasValidCardDateRange(startDate, expiredDate) {
    if (!startDate && !expiredDate) return true;
    const startKey = startDate ? getCardDateKey(startDate) : '';
    const expiredKey = expiredDate ? getCardDateKey(expiredDate) : '';
    if ((startDate && !startKey) || (expiredDate && !expiredKey)) return false;
    return !startKey || !expiredKey || startKey <= expiredKey;
}

const hasText = (value) => String(value ?? '').trim().length > 0;
const hasNumericValue = (value) => /^(?:[0-9]+(?:\.[0-9]*)?|\.[0-9]+)$/.test(String(value ?? '').trim());

export function getCreateContractRequirements(formData = {}, isCustomerDeviceOnlyEdit = false) {
    const requirements = [
        { key: 'nameEn', label: 'Name En', mainTab: 'customer', customerSubTab: 'information', complete: hasText(formData.nameEn) },
        { key: 'nameKh', label: 'Name Kh', mainTab: 'customer', customerSubTab: 'information', complete: hasText(formData.nameKh) },
        { key: 'gender', label: 'Gender', mainTab: 'customer', customerSubTab: 'information', complete: hasText(formData.gender) },
        { key: 'dob', label: 'Date of Birth', mainTab: 'customer', customerSubTab: 'information', complete: hasText(formData.dob) },
        { key: 'idType', label: 'ID Type', mainTab: 'customer', customerSubTab: 'information', complete: hasText(formData.idType) },
        { key: 'idNumber', label: 'ID Number', mainTab: 'customer', customerSubTab: 'information', complete: hasText(formData.idNumber) },
        {
            key: 'phones',
            label: 'Phone Number',
            mainTab: 'customer',
            customerSubTab: 'contact',
            focusField: 'phones',
            complete: Array.isArray(formData.phones) && formData.phones.some(hasText),
        },
        {
            key: 'relativePhones',
            label: 'Relative Phone',
            mainTab: 'customer',
            customerSubTab: 'contact',
            focusField: 'relativePhones',
            complete: Array.isArray(formData.relativePhones) && formData.relativePhones.some((relative) => (
                hasText(relative?.name) && hasText(relative?.phone) && hasText(relative?.relationship)
            )),
        },
        { key: 'permanentProvince', label: 'Permanent Address - Province', mainTab: 'customer', customerSubTab: 'address', focusField: 'permanentAddress', complete: hasText(formData.permanentProvince) },
        { key: 'permanentDistrict', label: 'Permanent Address - District', mainTab: 'customer', customerSubTab: 'address', focusField: 'permanentAddress', complete: hasText(formData.permanentDistrict) },
        { key: 'permanentCommune', label: 'Permanent Address - Commune', mainTab: 'customer', customerSubTab: 'address', focusField: 'permanentAddress', complete: hasText(formData.permanentCommune) },
        { key: 'productTypeId', label: 'Product Type', mainTab: 'device', complete: hasText(formData.productTypeId) },
        { key: 'deviceModel', label: 'Device Model', mainTab: 'device', complete: hasText(formData.deviceModel) },
        { key: 'color', label: 'Color', mainTab: 'device', complete: hasText(formData.color) },
        { key: 'version', label: 'Version', mainTab: 'device', complete: hasText(formData.version) },
        { key: 'modelNumber', label: 'Model Number', mainTab: 'device', complete: hasText(formData.modelNumber) },
        { key: 'serialNumber', label: 'Serial Number', mainTab: 'device', complete: hasText(formData.serialNumber) },
        { key: 'capacity', label: 'Capacity', mainTab: 'device', complete: hasText(formData.capacity) },
        { key: 'marketPrice', label: 'Market Price', mainTab: 'device', complete: hasNumericValue(formData.marketPrice) },
        { key: 'hotSale', label: 'Hot Sale', mainTab: 'device', complete: hasNumericValue(formData.hotSale) },
    ];

    if (!isCustomerDeviceOnlyEdit) {
        requirements.push(
            { key: 'product', label: 'Product', mainTab: 'contract', complete: hasText(formData.product) },
            { key: 'paymentMethod1', label: 'Payment Method 1', mainTab: 'contract', complete: hasText(formData.paymentMethod1 || formData.paymentMethod) },
            { key: 'frequency', label: 'Frequency', mainTab: 'contract', complete: hasText(formData.frequency) },
            { key: 'term', label: 'Term', mainTab: 'contract', complete: hasText(formData.term) },
            { key: 'pawnPrice', label: 'Pawn Price', mainTab: 'contract', complete: hasNumericValue(formData.pawnPrice) },
            { key: 'interestRate', label: 'Interest Rate', mainTab: 'contract', complete: hasNumericValue(formData.interestRate) },
            { key: 'principal', label: 'Principal Installment', mainTab: 'contract', complete: hasNumericValue(formData.principal) },
        );
    }

    return requirements;
}

export function getFirstIncompleteCreateContractRequirement(formData = {}, isCustomerDeviceOnlyEdit = false) {
    return getCreateContractRequirements(formData, isCustomerDeviceOnlyEdit)
        .find((requirement) => !requirement.complete) || null;
}

export function computeCreateContractProgress(formData = {}, isCustomerDeviceOnlyEdit = false) {
    const allChecks = getCreateContractRequirements(formData, isCustomerDeviceOnlyEdit);
    const completedCount = allChecks.filter((requirement) => requirement.complete).length;
    const percent = allChecks.length ? Math.round((completedCount / allChecks.length) * 100) : 0;
    const sectionComplete = (mainTab, customerSubTab) => {
        const sectionChecks = allChecks.filter((requirement) => (
            requirement.mainTab === mainTab
            && (customerSubTab === undefined || requirement.customerSubTab === customerSubTab)
        ));
        return sectionChecks.length > 0 && sectionChecks.every((requirement) => requirement.complete);
    };

    return {
        percent,
        customerInfoComplete: sectionComplete('customer', 'information'),
        customerContactComplete: sectionComplete('customer', 'contact'),
        customerAddressComplete: sectionComplete('customer', 'address'),
        contractComplete: sectionComplete('contract'),
        deviceComplete: sectionComplete('device'),
    };
}
