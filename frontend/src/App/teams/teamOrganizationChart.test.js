import assert from 'node:assert/strict';
import test from 'node:test';
import {
    buildOrganizationChartGroups,
    findMatchingOrganizationIds,
    getMemberInitials,
    getOrganizationChartStats,
} from './teamOrganizationChart.js';

test('groups people with the same role and reports-to value', () => {
    const rows = [
        { _id: 'manager', position: 'Manager', parentId: null },
        { _id: 'cs-a', position: 'CS & CO', parentId: 'manager' },
        { _id: 'cs-b', position: 'CS & CO', parentId: 'manager' },
        { _id: 'admin', position: 'Admin', parentId: 'manager' },
    ];

    const { roots, childrenByParentRowId } = buildOrganizationChartGroups(rows);
    const manager = roots[0];
    const children = childrenByParentRowId.get('manager');

    assert.equal(roots.length, 1);
    assert.equal(manager.position, 'Manager');
    assert.deepEqual(children.map((group) => group.position), ['CS & CO', 'Admin']);
    assert.equal(children[0].members.length, 2);
});

test('connects each child role to the exact parent member', () => {
    const rows = [
        { _id: 'manager-a', position: 'Manager', parentId: null },
        { _id: 'manager-b', position: 'Manager', parentId: null },
        { _id: 'manager-c', position: 'Manager', parentId: null },
        { _id: 'admin-a', position: 'Admin', parentId: 'manager-a' },
        { _id: 'admin-b', position: 'Admin', parentId: 'manager-a' },
        { _id: 'finance', position: 'Finance', parentId: 'manager-b' },
        { _id: 'hr', position: 'HR', parentId: 'manager-c' },
    ];

    const { roots, childrenByParentRowId } = buildOrganizationChartGroups(rows);
    const manager = roots[0];

    assert.equal(manager.members.length, 3);
    assert.deepEqual(childrenByParentRowId.get('manager-a').map((group) => group.position), ['Admin']);
    assert.equal(childrenByParentRowId.get('manager-a')[0].members.length, 2);
    assert.deepEqual(childrenByParentRowId.get('manager-b').map((group) => group.position), ['Finance']);
    assert.deepEqual(childrenByParentRowId.get('manager-c').map((group) => group.position), ['HR']);
    assert.equal(childrenByParentRowId.has('manager'), false);
});

test('computes chart statistics and search ancestor expansion', () => {
    const rows = [
        { _id: 'ceo', position: 'Director', parentId: null, teamMemberId: { name: 'Sokha' } },
        { _id: 'mgr', position: 'Manager', parentId: 'ceo', teamMemberId: { name: 'Dara' } },
        { _id: 'cs-1', position: 'CS & CO', parentId: 'mgr', teamMemberId: { name: 'Sreylen' } },
        { _id: 'cs-2', position: 'CS & CO', parentId: 'mgr', teamMemberId: { name: 'Bopha' } },
    ];

    const stats = getOrganizationChartStats(rows);
    assert.deepEqual(stats, {
        totalMembers: 4,
        roleCount: 3,
        rootCount: 1,
        maxDepth: 3,
    });

    const match = findMatchingOrganizationIds(rows, 'srey');
    assert.deepEqual([...match.matchedIds], ['cs-1']);
    assert.equal(match.ancestorIds.has('mgr'), true);
    assert.equal(match.ancestorIds.has('ceo'), true);
    assert.equal(getMemberInitials('Roeurn Sreylen'), 'RS');
    assert.equal(getMemberInitials('Dara'), 'DA');
});
