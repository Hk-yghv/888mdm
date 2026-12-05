export function mergeContractChanges(currentContracts, changes, { page, limit, cursor }) {
    const removedIds = new Set(changes.removedIds);
    const merged = new Map(currentContracts
        .filter((contract) => !removedIds.has(String(contract._id)))
        .map((contract) => [String(contract._id), contract]));
    const cursorTime = Date.parse(cursor);

    for (const contract of changes.contracts) {
        const id = String(contract._id);
        if (merged.has(id)) {
            merged.set(id, contract);
            continue;
        }
        const createdAt = Date.parse(contract.createdAt || '');
        if (page === 1 && Number.isFinite(createdAt) && createdAt > cursorTime) {
            merged.set(id, contract);
        }
    }

    return [...merged.values()]
        .sort((left, right) => (
            Date.parse(right.createdAt || 0) - Date.parse(left.createdAt || 0)
            || String(right._id).localeCompare(String(left._id))
        ))
        .slice(0, limit);
}
