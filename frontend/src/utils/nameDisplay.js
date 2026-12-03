const NAME_FIELDS = new Set([
    'checkedBy',
    'createdBy',
    'createBy',
    'enroleBy',
    'executedBy',
    'officerName',
    'payBy',
    'performedBy',
    'registrations',
    'registrationsBy',
    'submittedBy',
]);

function createNameLookup(names) {
    const lookup = new Map();
    const ambiguous = new Set();

    names.forEach((item) => {
        const displayName = item.displayName || item.name;
        [item.name, item.secureName].forEach((alias) => {
            if (!alias) return;
            if (lookup.has(alias) && lookup.get(alias) !== displayName) {
                ambiguous.add(alias);
            } else {
                lookup.set(alias, displayName);
            }
        });
    });

    ambiguous.forEach((alias) => lookup.delete(alias));
    return lookup;
}

export function getCurrentNameDisplay(value, names) {
    if (typeof value !== 'string') return value;
    return createNameLookup(names).get(value) || value;
}

export function updateConfiguredNameDisplays(value, names) {
    const lookup = createNameLookup(names);

    const visit = (item) => {
        if (Array.isArray(item)) return item.map(visit);
        if (!item || typeof item !== 'object') return item;

        return Object.fromEntries(Object.entries(item).map(([key, child]) => [
            key,
            NAME_FIELDS.has(key) && typeof child === 'string'
                ? lookup.get(child) || child
                : visit(child),
        ]));
    };

    return visit(value);
}
