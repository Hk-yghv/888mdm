const getId = (value) => String(value?._id || value || '');

const getRoleKey = (row) => {
    const parentId = getId(row.parentId);
    const position = String(row.position || '').trim().toLocaleLowerCase();
    return `${parentId || 'root'}\0${position}`;
};

export function buildOrganizationChartGroups(rows) {
    const rowsById = new Map(rows.map((row) => [getId(row), row]));
    const roleKeyByRowId = new Map(rows.map((row) => [getId(row), getRoleKey(row)]));
    const groupsByKey = new Map();
    const childrenByParentKey = new Map();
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
        const parentRoleKey = parentRow ? roleKeyByRowId.get(parentRowId) : '';

        if (!parentRoleKey || !groupsByKey.has(parentRoleKey)) {
            roots.push(group);
            continue;
        }

        const children = childrenByParentKey.get(parentRoleKey) || [];
        children.push(group);
        childrenByParentKey.set(parentRoleKey, children);
    }

    return { roots, childrenByParentKey };
}
