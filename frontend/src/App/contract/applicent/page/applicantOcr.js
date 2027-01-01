const ADDRESS_LEVELS = [
    ['Province', 'province'],
    ['District', 'district'],
    ['Commune', 'commune'],
    ['Village', 'village'],
];

function normalizeLocationName(value) {
    return String(value || '')
        .trim()
        .toLocaleLowerCase()
        .replace(/^(រាជធានី|ខេត្ត|ក្រុង|ស្រុក|ខណ្ឌ|ឃុំ|សង្កាត់|ភូមិ)\s*/u, '')
        .replace(/[\s.,-]+/g, '');
}

export function mapScannedAddress(fields, prefix, locationIndex) {
    let parent = null;
    const mapped = {};

    ADDRESS_LEVELS.forEach(([suffix, level], index) => {
        const key = `${prefix}${suffix}`;
        const value = String(fields[key] || '').trim();
        if (!value) {
            parent = null;
            return;
        }

        const options = index === 0
            ? locationIndex?.provinceLocations || []
            : parent
                ? locationIndex?.locationsByParentId?.get(parent.id) || []
                : [];
        const normalizedValue = normalizeLocationName(value);
        const match = options.find((location) => (
            location.level === level
            && [location.name, location.nameKh, location.nameEn]
                .some((name) => normalizeLocationName(name) === normalizedValue)
        ));
        mapped[key] = match?.name || value;
        parent = match || null;
    });

    return mapped;
}

export function hasUnmatchedAddress(fields, prefix, locationIndex) {
    let parent = null;

    for (let index = 0; index < ADDRESS_LEVELS.length; index += 1) {
        const [suffix, level] = ADDRESS_LEVELS[index];
        const value = String(fields[`${prefix}${suffix}`] || '').trim();
        if (!value) {
            parent = null;
            continue;
        }
        const options = index === 0
            ? locationIndex?.provinceLocations || []
            : parent
                ? locationIndex?.locationsByParentId?.get(parent.id) || []
                : [];
        const normalizedValue = normalizeLocationName(value);
        parent = options.find((location) => (
            location.level === level
            && [location.name, location.nameKh, location.nameEn]
                .some((name) => normalizeLocationName(name) === normalizedValue)
        )) || null;
        if (!parent) return true;
    }

    return false;
}

export function getUnmatchedAddressPrefix(fields, locationIndex) {
    return ['permanent', 'current', 'birth'].find((prefix) => (
        ADDRESS_LEVELS.some(([suffix]) => fields[`${prefix}${suffix}`])
        && hasUnmatchedAddress(fields, prefix, locationIndex)
    )) || '';
}

export function prepareApplicantOcrFields(fields, locationIndex) {
    const prepared = Object.fromEntries(Object.entries(fields || {})
        .filter(([, value]) => typeof value === 'string' && value.trim())
        .map(([key, value]) => [key, value.trim()]));

    ['birth', 'permanent', 'current'].forEach((prefix) => {
        Object.assign(prepared, mapScannedAddress(prepared, prefix, locationIndex));
    });
    return prepared;
}
