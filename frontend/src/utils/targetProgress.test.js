import test from 'node:test';
import assert from 'node:assert/strict';
import { getTargetProgressSummary } from './targetProgress.js';

test('reports the remaining target amount and percentage when below goal', () => {
    assert.deepEqual(getTargetProgressSummary({ actual: 70, goal: 100 }), {
        actual: 70,
        goal: 100,
        percentage: 70,
        remaining: 30,
        excess: 0,
        achieved: false,
    });
});

test('reports achievement above 100 percent without capping the percentage', () => {
    assert.deepEqual(getTargetProgressSummary({ actual: 125, goal: 100 }), {
        actual: 125,
        goal: 100,
        percentage: 125,
        remaining: 0,
        excess: 25,
        achieved: true,
    });
});
