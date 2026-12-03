export default function formatMoney(value) {
    const amount = Number(typeof value === 'string' ? value.replace(/[$,\s]/g, '') : value);
    return Number.isFinite(amount)
        ? `$${amount.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
        : '—';
}
