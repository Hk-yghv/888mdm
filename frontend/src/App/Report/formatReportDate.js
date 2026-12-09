const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export default function formatReportDate(value) {
    let year;
    let month;
    let day;

    if (value instanceof Date && !Number.isNaN(value.getTime())) {
        year = value.getFullYear();
        month = value.getMonth() + 1;
        day = value.getDate();
    } else {
        const text = String(value ?? '').trim();
        const isoMatch = text.match(/^(\d{4})-(\d{2})-(\d{2})(?:$|T)/);
        const dayFirstMatch = text.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})(?:\s|$)/);
        if (isoMatch) {
            year = Number(isoMatch[1]);
            month = Number(isoMatch[2]);
            day = Number(isoMatch[3]);
        } else if (dayFirstMatch) {
            day = Number(dayFirstMatch[1]);
            month = Number(dayFirstMatch[2]);
            year = Number(dayFirstMatch[3]);
        } else {
            return '';
        }
    }

    const date = new Date(Date.UTC(year, month - 1, day));
    if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return '';

    return `${String(day).padStart(2, '0')}-${MONTHS[month - 1]}-${String(year).slice(-2)}`;
}
