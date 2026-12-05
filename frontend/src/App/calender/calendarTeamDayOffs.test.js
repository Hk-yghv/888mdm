import test from 'node:test';
import assert from 'node:assert/strict';
import { groupTeamDayOffsByDate } from './calendarTeamDayOffs.js';

test('groups each team member on every inclusive day off date', () => {
    const dayOffs = [
        {
            _id: 'dayoff-1',
            teamMemberId: { _id: 'member-1', name: 'Member One' },
            memberName: 'Member One',
            fromDate: '2026-10-25',
            toDate: '2026-10-27',
        },
        {
            _id: 'dayoff-2',
            teamMemberId: 'member-1',
            memberName: 'Member One',
            fromDate: '2026-10-26',
            toDate: '2026-10-26',
        },
        {
            _id: 'dayoff-3',
            teamMemberId: { _id: 'member-2', name: 'Member Two' },
            memberName: 'Member Two',
            fromDate: '2026-10-26',
            toDate: '2026-10-26',
        },
    ];

    const grouped = groupTeamDayOffsByDate(dayOffs, '2026-10-26', '2026-10-31');

    assert.deepEqual(grouped.get('2026-10-26').map(({ id }) => id), ['member-1', 'member-2']);
    assert.equal(grouped.has('2026-10-25'), false);
    assert.equal(grouped.get('2026-10-27').length, 1);
});

test('ignores malformed and out-of-range day off records', () => {
    const dayOffs = [
        { _id: 'invalid', fromDate: '2026-02-30', toDate: '2026-03-01' },
        { _id: 'outside', fromDate: '2026-09-01', toDate: '2026-09-02' },
    ];

    assert.equal(groupTeamDayOffsByDate(dayOffs, '2026-10-01', '2026-10-31').size, 0);
});
