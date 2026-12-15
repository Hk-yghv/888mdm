const getId = (value) => String(value?._id || value || '');

const getRoleKey = (row) => {
    const parentId = getId(row.parentId);
    const position = String(row.position || '').trim().toLocaleLowerCase();
    return `${parentId || 'root'}\0${position}`;
};

export function buildOrganizationChartGroups(rows) {
    const rowsById = new Map(rows.map((row) => [getId(row), row]));
    const groupsByKey = new Map();
    const childrenByParentRowId = new Map();
    const roots = [];

    for (const row of rows) {
        const roleKey = getRoleKey(row);
        const group = groupsByKey.get(roleKey) || {
            key: roleKey,
            position: row.position,
            members: [],
        };
        group.members.push(row);
        groupsByKey.set(roleKey, group);
    }

    for (const group of groupsByKey.values()) {
        const firstMember = group.members[0];
        const parentRowId = getId(firstMember.parentId);
        const parentRow = rowsById.get(parentRowId);

        if (!parentRow) {
            roots.push(group);
            continue;
        }

        const children = childrenByParentRowId.get(parentRowId) || [];
        children.push(group);
        childrenByParentRowId.set(parentRowId, children);
    }

    return { roots, childrenByParentRowId };
}

export function getOrganizationChartStats(rows) {
    const { roots, childrenByParentRowId } = buildOrganizationChartGroups(rows);
    const seenRoles = new Set();
    let maxDepth = 0;

    const visitGroup = (group, depth) => {
        seenRoles.add(group.key);
        if (depth > maxDepth) maxDepth = depth;
        for (const memberRow of group.members) {
            const children = childrenByParentRowId.get(getId(memberRow)) || [];
            for (const childGroup of children) {
                visitGroup(childGroup, depth + 1);
            }
        }
    };

    for (const root of roots) {
        visitGroup(root, 1);
    }

    return {
        totalMembers: rows.length,
        roleCount: seenRoles.size,
        rootCount: roots.length,
        maxDepth,
    };
}

export function findMatchingOrganizationIds(rows, query) {
    const normalized = String(query || '').trim().toLocaleLowerCase();
    const matchedIds = new Set();
    const ancestorIds = new Set();
    if (!normalized) return { matchedIds, ancestorIds };

    const rowsById = new Map(rows.map((row) => [getId(row), row]));

    for (const row of rows) {
        const id = getId(row);
        const name = String(row.teamMemberId?.name || '').toLocaleLowerCase();
        const position = String(row.position || '').toLocaleLowerCase();
        if (!name.includes(normalized) && !position.includes(normalized)) continue;

        matchedIds.add(id);
        let cursor = rowsById.get(getId(row.parentId));
        const visited = new Set([id]);
        while (cursor) {
            const parentId = getId(cursor);
            if (!parentId || visited.has(parentId)) break;
            visited.add(parentId);
            ancestorIds.add(parentId);
            cursor = rowsById.get(getId(cursor.parentId));
        }
    }

    return { matchedIds, ancestorIds };
}

export function getMemberInitials(name) {
    const parts = String(name || '').trim().split(/\s+/).filter(Boolean);
    if (!parts.length) return '';
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return `${parts[0][0] || ''}${parts[parts.length - 1][0] || ''}`.toUpperCase();
}
