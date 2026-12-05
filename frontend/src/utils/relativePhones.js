export function createEmptyRelativePhone() {
    return { name: '', phone: '', relationship: '' };
}

export function normalizeRelativePhones(value) {
    const entries = Array.isArray(value)
        ? value
        : value === undefined || value === null || value === ''
            ? []
            : [value];

    return entries.map((entry) => {
        if (typeof entry === 'string') {
            return { name: '', phone: entry, relationship: '' };
        }

        const relative = entry && typeof entry === 'object' && !Array.isArray(entry) ? entry : {};
        return {
            name: typeof relative.name === 'string' ? relative.name : '',
            phone: typeof relative.phone === 'string' ? relative.phone : '',
            relationship: typeof relative.relationship === 'string' ? relative.relationship : '',
        };
    });
}
