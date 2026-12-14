export function normalizeHistoryServiceEntries(value) {
    const entries = Array.isArray(value) ? value : typeof value === 'string' && value.trim() ? [value.trim()] : [];
    return entries.flatMap((entry, index) => {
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
            settingId: String(entry.settingId || entry._id || `saved-${index}`),
            name: String(entry.name || ''),
            status: String(entry.status || ''),
            description: String(entry.description || ''),
            legacy: Boolean(entry.legacy),
        }];
    });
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
