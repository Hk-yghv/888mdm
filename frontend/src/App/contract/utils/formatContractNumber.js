export default function formatContractNumber(value) {
    if (value === null || value === undefined || value === '') return '—';

    const raw = String(value).trim();
    const match = raw.match(/^(?:HV-HQ-)?(\d+)$/);
    if (!match) return raw;

    return `HV-HQ-${match[1].padStart(7, '0')}`;
}
