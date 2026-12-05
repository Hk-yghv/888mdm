let currentBrandId = '';
let currentSubBrandId = '';

export function setCurrentBrandContext(brandId, subBrandId) {
    currentBrandId = typeof brandId === 'string' ? brandId : '';
    currentSubBrandId = typeof subBrandId === 'string' ? subBrandId : '';
}

export function getCurrentBrandId() {
    return currentBrandId;
}

export function getCurrentSubBrandId() {
    return currentSubBrandId;
}

export function isCurrentBrandRecord(record, currentBrandId = getCurrentBrandId()) {
    if (!currentBrandId || !record) return false;
    const target = String(currentBrandId);
    const refBrandId = record?.brandId?._id || (
        typeof record?.brandId === 'string' && !/^BR-/i.test(record.brandId)
            ? record.brandId
            : ''
    );
    if (refBrandId) return String(refBrandId) === target;
    const ownId = record?._id || (typeof record === 'string' ? record : '');
    return Boolean(ownId && String(ownId) === target);
}

export function filterCurrentBrandRecords(records, currentBrandId = getCurrentBrandId()) {
    return records.filter((record) => isCurrentBrandRecord(record, currentBrandId));
}
