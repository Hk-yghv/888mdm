import test from 'node:test';
import assert from 'node:assert/strict';
import { validateContractActionDates } from './contractActionDates.js';

test('CEO approval cannot be earlier than the request timestamp', () => {
  const contract = { createdAt: new Date('2026-12-04T07:20:00.000Z') };

  assert.match(validateContractActionDates({
    action: 'approve',
    date: '04-12-2026',
    time: '02:19 PM',
    contract,
  }), /cannot be before the request time/);
  assert.equal(validateContractActionDates({
    action: 'approve',
    date: '04-12-2026',
    time: '02:20 PM',
    contract,
  }), '');
});

test('CEO approval cannot be earlier than the submitted registration date and time', () => {
  const contract = {
    createdAt: new Date('2026-12-03T07:20:00.000Z'),
    registrationDate: { date: '04-12-2026', time: '02:30 PM' },
  };

  assert.match(validateContractActionDates({
    action: 'approve',
    date: '04-12-2026',
    time: '02:29 PM',
    contract,
  }), /cannot be before the request time/);
  assert.equal(validateContractActionDates({
    action: 'approve',
    date: '04-12-2026',
    time: '02:30 PM',
    contract,
  }), '');
});

test('registration date is the minimum even when the contract was created later', () => {
  const contract = {
    createdAt: new Date('2026-12-05T07:20:00.000Z'),
    registrationDate: { date: '26-10-2026', time: '02:32 PM' },
  };

  assert.match(validateContractActionDates({
    action: 'approve',
    date: '26-10-2026',
    time: '02:31 PM',
    contract,
  }), /cannot be before the request time/);
  assert.equal(validateContractActionDates({
    action: 'approve',
    date: '26-10-2026',
    time: '02:32 PM',
    contract,
  }), '');
});

test('CEO approval rounds up to the next selectable minute', () => {
  const contract = { createdAt: new Date('2026-12-04T07:20:30.000Z') };

  assert.match(validateContractActionDates({
    action: 'approve',
    date: '04-12-2026',
    time: '02:20 PM',
    contract,
  }), /cannot be before the request time/);
  assert.equal(validateContractActionDates({
    action: 'approve',
    date: '04-12-2026',
    time: '02:21 PM',
    contract,
  }), '');
});

test('enrolment date cannot be earlier than the approval date', () => {
  const contract = { approval: { date: '04-12-2026', time: '02:20 PM' } };

  assert.match(validateContractActionDates({
    action: 'enrole',
    date: '03-12-2026',
    contract,
  }), /cannot be before the approval date/);
  assert.equal(validateContractActionDates({
    action: 'enrole',
    date: '04-12-2026',
    contract,
  }), '');
});

test('payment must be on or after enrolment and not before approval datetime', () => {
  const contract = {
    approval: { date: '04-12-2026', time: '02:20 PM' },
    enrollment: { date: '04-12-2026' },
  };

  assert.match(validateContractActionDates({
    action: 'disburse',
    date: '03-12-2026',
    time: '02:21 PM',
    contract,
  }), /cannot be before the enrolment date/);
  assert.match(validateContractActionDates({
    action: 'disburse',
    date: '04-12-2026',
    time: '02:19 PM',
    contract,
  }), /cannot be before the approval date and time/);
  assert.equal(validateContractActionDates({
    action: 'disburse',
    date: '05-12-2026',
    time: '02:19 PM',
    contract,
  }), '');
});
