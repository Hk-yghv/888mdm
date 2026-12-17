import assert from 'node:assert/strict';
import test from 'node:test';
import {
  ALERT_ARCHIVE_HEADERS,
  toAlertArchiveRow,
  validateAppsScriptUrl,
} from './botAlertArchive.js';

test('accepts only HTTPS Apps Script Web App deployment URLs', () => {
  const url = 'https://script.google.com/macros/s/deployment-id/exec';
  assert.equal(validateAppsScriptUrl(url), url);
  assert.throws(() => validateAppsScriptUrl('http://script.google.com/macros/s/id/exec'), /HTTPS Apps Script Web App URL/);
  assert.throws(() => validateAppsScriptUrl('https://example.com/collect'), /HTTPS Apps Script Web App URL/);
});

test('serializes only the Bot Alert delivery fields for the archive sheet', () => {
  const row = toAlertArchiveRow({
    _id: 'delivery-id',
    key: 'WF:code:record:timestamp:destination',
    alertType: 'WF',
    codeSettingId: 'code-id',
    botSettingId: 'destination-id',
    recordId: 'record-id',
    runDate: '2026-12-17',
    text: 'Contract submitted',
    scheduledAt: new Date('2026-12-17T05:00:00.000Z'),
    status: 'sent',
    attempts: 1,
    lastError: '',
    sentAt: new Date('2026-12-17T05:00:01.000Z'),
    createdAt: new Date('2026-12-17T04:59:59.000Z'),
    updatedAt: new Date('2026-12-17T05:00:01.000Z'),
  });

  assert.equal(row.length, ALERT_ARCHIVE_HEADERS.length);
  assert.deepEqual(row, [
    'delivery-id',
    'WF:code:record:timestamp:destination',
    'WF',
    'code-id',
    'destination-id',
    'record-id',
    '2026-12-17',
    'Contract submitted',
    '2026-12-17T05:00:00.000Z',
    'sent',
    1,
    '',
    '2026-12-17T05:00:01.000Z',
    '2026-12-17T04:59:59.000Z',
    '2026-12-17T05:00:01.000Z',
  ]);
});
