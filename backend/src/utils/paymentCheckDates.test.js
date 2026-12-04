import test from 'node:test';
import assert from 'node:assert/strict';
import { validatePaymentCheckDateTime } from './paymentCheckDates.js';

test('check timestamp cannot be earlier than the paid timestamp', () => {
  const payment = { date: '2026-12-04', time: '02:20 PM' };

  assert.match(validatePaymentCheckDateTime({
    payment,
    checkedDate: '2026-12-04',
    checkedTime: '02:19 PM',
  }), /cannot be before the paid date and time/);
  assert.match(validatePaymentCheckDateTime({
    payment,
    checkedDate: '2026-12-03',
    checkedTime: '15:00',
  }), /cannot be before the paid date and time/);
  assert.equal(validatePaymentCheckDateTime({
    payment,
    checkedDate: '2026-12-04',
    checkedTime: '02:20 PM',
  }), '');
});

test('later check dates allow earlier clock times', () => {
  assert.equal(validatePaymentCheckDateTime({
    payment: { date: '2026-12-04', time: '02:20 PM' },
    checkedDate: '2026-12-05',
    checkedTime: '09:00 AM',
  }), '');
});

test('uses recordedAt rounded up to a minute when paid date or time is missing', () => {
  const payment = { recordedAt: new Date('2026-12-04T07:20:30.000Z') };

  assert.match(validatePaymentCheckDateTime({
    payment,
    checkedDate: '2026-12-04',
    checkedTime: '02:20 PM',
  }), /cannot be before the paid date and time/);
  assert.equal(validatePaymentCheckDateTime({
    payment,
    checkedDate: '2026-12-04',
    checkedTime: '02:21 PM',
  }), '');
});
