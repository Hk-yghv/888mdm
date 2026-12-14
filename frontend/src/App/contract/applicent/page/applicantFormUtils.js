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
