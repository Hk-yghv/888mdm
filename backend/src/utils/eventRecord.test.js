import test from 'node:test';
import assert from 'node:assert/strict';
import {
    isValidEventRecordDate,
    parseEventDetailPayload,
    parseEventRecordPayload,
} from './eventRecord.js';

test('validates Event Record dates', () => {
    assert.equal(isValidEventRecordDate('2026-12-14'), true);
    assert.equal(isValidEventRecordDate('2026-02-30'), false);
    assert.equal(isValidEventRecordDate('14-12-2026'), false);
});

test('parses required Event Record fields', () => {
    assert.deepEqual(parseEventRecordPayload({
        date: '2026-12-14',
        title: '  Follow-up  ',
    }), {
        date: '2026-12-14',
        title: 'Follow-up',
    });
});

test('parses Event Detail fields with an optional end time', () => {
    assert.deepEqual(parseEventDetailPayload({
        startTime: '09:00',
        endTime: '',
        title: 'Customer call',
        process: 'Discuss payment',
        completion: 'Customer confirmed',
    }), {
        startTime: '09:00',
        endTime: '',
        title: 'Customer call',
        process: 'Discuss payment',
        completion: 'Customer confirmed',
    });
});

test('rejects missing Event Detail fields', () => {
    assert.throws(
        () => parseEventDetailPayload({
            startTime: '09:00',
            title: '',
            process: 'Call customer',
            completion: 'Completed',
        }),
        /Event Title is required/,
    );
});
