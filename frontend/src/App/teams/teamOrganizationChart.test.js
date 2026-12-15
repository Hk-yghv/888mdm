import assert from 'node:assert/strict';
import test from 'node:test';
import { buildOrganizationChartGroups } from './teamOrganizationChart.js';

test('groups people with the same role and reports-to value', () => {
    const rows = [
        { _id: 'manager', position: 'Manager', parentId: null },
        { _id: 'cs-a', position: 'CS & CO', parentId: 'manager' },
        { _id: 'cs-b', position: 'CS & CO', parentId: 'manager' },
        { _id: 'admin', position: 'Admin', parentId: 'manager' },
    ];

    const { roots, childrenByParentKey } = buildOrganizationChartGroups(rows);
    const manager = roots[0];
    const children = childrenByParentKey.get(manager.key);

    assert.equal(roots.length, 1);
    assert.equal(manager.position, 'Manager');
    assert.deepEqual(children.map((group) => group.position), ['CS & CO', 'Admin']);
    assert.equal(children[0].members.length, 2);
});

test('connects a child role to the parent role group', () => {
    const rows = [
        { _id: 'manager-a', position: 'Manager', parentId: null },
        { _id: 'manager-b', position: 'Manager', parentId: null },
        { _id: 'admin', position: 'Admin', parentId: 'manager-a' },
    ];

    const { roots, childrenByParentKey } = buildOrganizationChartGroups(rows);
    const manager = roots[0];
    const children = childrenByParentKey.get(manager.key);

    assert.equal(manager.members.length, 2);
    assert.equal(children.length, 1);
    assert.equal(children[0].position, 'Admin');
});
