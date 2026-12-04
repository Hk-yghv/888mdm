import assert from 'node:assert/strict';
import test from 'node:test';
import { isValidCalendarDate, normalizeCalendarEvent, readDateRange } from './calendarEvents.js';

test('validates calendar dates without accepting overflow dates', () => {
  assert.equal(isValidCalendarDate('2024-02-29'), true);
  assert.equal(isValidCalendarDate('2025-02-29'), false);
  assert.equal(isValidCalendarDate('2025-2-03'), false);
});

test('normalizes calendar event fields and defaults optional values', () => {
  assert.deepEqual(normalizeCalendarEvent({
    date: '2026-12-03',
    title: '  Team meeting  ',
  }), {
    date: '2026-12-03',
    title: 'Team meeting',
    note: '',
    type: 'note',
    visibility: 'public',
    brand: '',
  });
});

test('rejects invalid event input and oversized calendar ranges', () => {
  assert.throws(() => normalizeCalendarEvent({
    date: '2026-02-30',
    title: 'Meeting',
  }), /valid YYYY-MM-DD date/);
  assert.throws(() => normalizeCalendarEvent({
    date: '2026-12-03',
    title: ' ',
  }), /Title is required/);
  assert.throws(() => normalizeCalendarEvent({
    date: '2026-12-03',
    title: 'Meeting',
    type: 'other',
  }), /valid calendar entry type/);
  assert.throws(() => readDateRange({
    startDate: '2026-01-01',
    endDate: '2027-01-03',
  }), /must not exceed 366 days/);
});
