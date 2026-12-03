const formatDateTime = (dateVal, timeVal) => {
    if (!dateVal) return '—';

    if (typeof dateVal === 'string') {
        const trimmed = dateVal.trim();
        const dayFirstMatch = trimmed.match(/^(\d{2})[-/](\d{2})[-/](\d{4})$/);
        if (dayFirstMatch) {
            const formatted = `${dayFirstMatch[1]}-${dayFirstMatch[2]}-${dayFirstMatch[3]}`;
            return timeVal ? `${formatted} ${timeVal}` : formatted;
        }

        const isoDateMatch = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})$/);
        if (isoDateMatch) {
            const formatted = `${isoDateMatch[3]}-${isoDateMatch[2]}-${isoDateMatch[1]}`;
            return timeVal ? `${formatted} ${timeVal}` : formatted;
        }

        const parsed = new Date(trimmed);
        if (!Number.isNaN(parsed.getTime())) {
            const dd = String(parsed.getDate()).padStart(2, '0');
            const mm = String(parsed.getMonth() + 1).padStart(2, '0');
            const yyyy = parsed.getFullYear();
            const formatted = `${dd}-${mm}-${yyyy}`;
            return timeVal ? `${formatted} ${timeVal}` : parsed.toLocaleString();
        }

        return timeVal ? `${trimmed} ${timeVal}` : trimmed;
    }

    if (dateVal instanceof Date && !Number.isNaN(dateVal.getTime())) {
        const dd = String(dateVal.getDate()).padStart(2, '0');
        const mm = String(dateVal.getMonth() + 1).padStart(2, '0');
        const yyyy = dateVal.getFullYear();
        const formatted = `${dd}-${mm}-${yyyy}`;
        return timeVal ? `${formatted} ${timeVal}` : dateVal.toLocaleString();
    }

    return '—';
};

export default formatDateTime;
