import test from 'node:test';
import assert from 'node:assert/strict';
import {
    formatCommentWithCurrentDate,
    getCommentDisplayContent,
    getContractCommentSummary,
    isCommentCreatedToday,
    isCommentExpired,
    stripLeadingKhmerDatePrefix,
} from './commentDateUtils.js';

test('formats comments with Khmer current date before the pipe separator and avoids double prefixing', () => {
    const formatted = formatCommentWithCurrentDate('Customer promised to pay tomorrow', '26-12-2026');
    assert.equal(formatted, 'ថ្ងៃទី26 ខែ12 ឆ្នាំ 2026 | Customer promised to pay tomorrow');

    const reStamped = formatCommentWithCurrentDate(formatted, '27-12-2026');
    assert.equal(reStamped, 'ថ្ងៃទី27 ខែ12 ឆ្នាំ 2026 | Customer promised to pay tomorrow');
    assert.equal(stripLeadingKhmerDatePrefix(reStamped), 'Customer promised to pay tomorrow');
});

test('keeps prefixed date text intact for display while stripping it for editing', () => {
    const comment = {
        text: 'ថ្ងៃទី26 ខែ12 ឆ្នាំ 2026 | Follow up call',
        expirationType: 'untilNext',
        contactVia: 'Telegram',
        createdAt: '2026-12-26T03:00:00.000Z',
    };
    const display = getCommentDisplayContent(comment);
    assert.equal(display.text, 'ថ្ងៃទី26 ខែ12 ឆ្នាំ 2026 | Follow up call');
    assert.equal(display.editText, 'Follow up call');
    assert.equal(isCommentExpired(comment, '2026-12-30'), false);
});

test('summarizes active comment and contactVia for installment rows', () => {
    const summary = getContractCommentSummary({
        comments: [
            {
                commentId: 'c1',
                text: 'ថ្ងៃទី26 ខែ12 ឆ្នាំ 2026 | Called customer',
                contactVia: 'Phone Call',
                expirationType: 'oneDay',
                expirationDate: '2026-12-27',
                createdAt: '2026-12-26T03:00:00.000Z',
            },
        ],
    }, '2026-12-26');
    assert.equal(summary.hasActiveComment, true);
    assert.equal(summary.commentText, 'ថ្ងៃទី26 ខែ12 ឆ្នាំ 2026 | Called customer');
    assert.equal(summary.contactVia, 'Phone Call');

    const expiredSummary = getContractCommentSummary({
        comments: [
            {
                commentId: 'c1',
                text: 'ថ្ងៃទី26 ខែ12 ឆ្នាំ 2026 | Called customer',
                contactVia: 'Phone Call',
                expirationType: 'oneDay',
                expirationDate: '2026-12-27',
                createdAt: '2026-12-26T03:00:00.000Z',
            },
        ],
    }, '2026-12-28');
    assert.equal(expiredSummary.hasActiveComment, false);
    assert.equal(expiredSummary.commentText, '');
});

test('detects comments created on the current Cambodia date', () => {
    assert.equal(
        isCommentCreatedToday({ createdAt: '2026-12-29T04:00:00.000Z' }, '2026-12-29'),
        true,
    );
    assert.equal(
        isCommentCreatedToday({ createdAt: '2026-12-28T20:00:00.000Z' }, '2026-12-29'),
        true,
    );
    assert.equal(
        isCommentCreatedToday({ createdAt: '2026-12-28T10:00:00.000Z' }, '2026-12-29'),
        false,
    );
});
