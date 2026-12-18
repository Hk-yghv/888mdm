let currentBrandId = '';
let currentSubBrandId = '';
let currentBrandName = '';
const listeners = new Set();

export function setCurrentBrandContext(brandId, subBrandId, brandName = '') {
    currentBrandId = typeof brandId === 'string' ? brandId : '';
    currentSubBrandId = typeof subBrandId === 'string' ? subBrandId : '';
    currentBrandName = typeof brandName === 'string' ? brandName : '';
    listeners.forEach((listener) => listener());
}

export function getCurrentBrandId() {
    return currentBrandId;
}

export function getCurrentBrandName() {
    return currentBrandName;
}

export function subscribeCurrentBrandContext(listener) {
    listeners.add(listener);
    return () => listeners.delete(listener);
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
