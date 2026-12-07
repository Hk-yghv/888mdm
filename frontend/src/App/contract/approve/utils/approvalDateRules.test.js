import test from 'node:test';
import assert from 'node:assert/strict';
import {
    getActionMinimumDate,
    getActionMinimumTime,
    getAutomaticPeriodForHour,
    validateActionDateTime,
} from './approvalDateRules.js';

test('automatically selects the requested AM/PM period when changing the hour', () => {
    assert.equal(getAutomaticPeriodForHour('08', 'PM'), 'AM');
    assert.equal(getAutomaticPeriodForHour('12', 'AM'), 'PM');
    assert.equal(getAutomaticPeriodForHour('05', 'AM'), 'PM');
    assert.equal(getAutomaticPeriodForHour('09', 'PM'), 'PM');
});

test('CEO approval is constrained by the request date and time', () => {
    const itemData = { createdAt: '2026-12-04T07:20:00.000Z' };

    assert.equal(getActionMinimumDate('approve', itemData), '04-12-2026');
    assert.equal(getActionMinimumTime('approve', '04-12-2026', itemData), '02:20 PM');
    assert.match(validateActionDateTime({
        actionType: 'approve',
        date: '04-12-2026',
        time: '02:19 PM',
        itemData,
    }), /មិនអាចមុនពេលវេលាស្នើសុំបានទេ/);
    assert.equal(validateActionDateTime({
        actionType: 'approve',
        date: '04-12-2026',
        time: '02:20 PM',
        itemData,
    }), '');
});

test('CEO approval is constrained by the submitted registration date and time', () => {
    const itemData = {
        createdAt: '2026-12-03T07:20:00.000Z',
        registrationDate: { date: '04-12-2026', time: '02:30 PM' },
    };

    assert.equal(getActionMinimumDate('approve', itemData), '04-12-2026');
    assert.equal(getActionMinimumTime('approve', '04-12-2026', itemData), '02:30 PM');
    assert.match(validateActionDateTime({
        actionType: 'approve',
        date: '04-12-2026',
        time: '02:29 PM',
        itemData,
    }), /មិនអាចមុនពេលវេលាស្នើសុំបានទេ/);
    assert.equal(validateActionDateTime({
        actionType: 'approve',
        date: '04-12-2026',
        time: '02:30 PM',
        itemData,
    }), '');
});

test('submitted registration date remains the minimum even when the record was created later', () => {
    const itemData = {
        createdAt: '2026-12-05T07:20:00.000Z',
        registrationDate: { date: '26-10-2026', time: '02:32 PM' },
    };

    assert.equal(getActionMinimumDate('approve', itemData), '26-10-2026');
    assert.equal(getActionMinimumTime('approve', '26-10-2026', itemData), '02:32 PM');
    assert.match(validateActionDateTime({
        actionType: 'approve',
        date: '26-10-2026',
        time: '02:31 PM',
        itemData,
    }), /មិនអាចមុនពេលវេលាស្នើសុំបានទេ/);
    assert.equal(validateActionDateTime({
        actionType: 'approve',
        date: '26-10-2026',
        time: '02:32 PM',
        itemData,
    }), '');
});

test('CEO approval minute rounds up when the request includes seconds', () => {
    const itemData = { createdAt: '2026-12-04T07:20:30.000Z' };

    assert.equal(getActionMinimumTime('approve', '04-12-2026', itemData), '02:21 PM');
    assert.match(validateActionDateTime({
        actionType: 'approve',
        date: '04-12-2026',
        time: '02:20 PM',
        itemData,
    }), /មិនអាចមុនពេលវេលាស្នើសុំបានទេ/);
});

test('enrolment is constrained by the saved CEO approval date', () => {
    const itemData = { approval: { date: '04-12-2026', time: '02:20 PM' } };

    assert.equal(getActionMinimumDate('enrole', itemData), '04-12-2026');
    assert.match(validateActionDateTime({
        actionType: 'enrole',
        date: '03-12-2026',
        itemData,
    }), /មិនអាចមុនថ្ងៃ Approve បានទេ/);
    assert.equal(validateActionDateTime({
        actionType: 'enrole',
        date: '04-12-2026',
        itemData,
    }), '');
});

test('accounting is constrained by enrolment date and approval datetime', () => {
    const itemData = {
        approval: { date: '04-12-2026', time: '02:20 PM' },
        enrollment: { date: '04-12-2026' },
    };

    assert.equal(getActionMinimumDate('disburse', itemData), '04-12-2026');
    assert.equal(getActionMinimumTime('disburse', '04-12-2026', itemData), '02:20 PM');
    assert.match(validateActionDateTime({
        actionType: 'disburse',
        date: '04-12-2026',
        time: '02:19 PM',
        itemData,
    }), /មិនអាចមុនថ្ងៃ និងម៉ោង Approve បានទេ/);
    assert.equal(validateActionDateTime({
        actionType: 'disburse',
        date: '05-12-2026',
        time: '02:19 PM',
        itemData,
    }), '');
});
