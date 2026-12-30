import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildLostModeAlertMessage,
  getAlertType,
  getNextBotSendAt,
  isDayOffAlertDue,
  isInstallmentAlertDue,
  renderAlertDescription,
  runScheduledTelegramAlerts,
} from './telegramAlerts.js';

test('formats LMS messages with separate copy buttons for Description and Phone Number', () => {
  assert.deepEqual(buildLostModeAlertMessage('Device {serial}', '+85512345678', 'SYS-0001'), {
    text: 'Description: Device {serial}\n\nContract Sys: SYS-0001\n\nPhone Number: +85512345678',
    replyMarkup: {
      inline_keyboard: [[
        { text: 'Copy Description', copy_text: { text: 'Device {serial}' } },
        { text: 'Copy Phone Number', copy_text: { text: '+85512345678' } },
      ], [
        { text: 'Copy Serial Number', copy_text: { text: '' } },
        { text: 'Copy Customer Name', copy_text: { text: '' } },
      ]],
    },
  });
});

test('adds Mosyle device buttons only when an UDID is present', () => {
  assert.deepEqual(buildLostModeAlertMessage('Device', '+85512345678', 'SYS-0001', 'UDID-123', 'SERIAL-123', 'Jane Doe'), {
    text: 'Description: Device\n\nContract Sys: SYS-0001\n\nPhone Number: +85512345678',
    replyMarkup: {
      inline_keyboard: [
        [
          { text: 'Copy Description', copy_text: { text: 'Device' } },
          { text: 'Copy Phone Number', copy_text: { text: '+85512345678' } },
        ],
        [
          { text: 'Copy Serial Number', copy_text: { text: 'SERIAL-123' } },
          { text: 'Copy Customer Name', copy_text: { text: 'Jane Doe' } },
        ],
        [
          { text: 'Go to Device', url: 'https://mybusiness.mosyle.com/#device_UDID-123' },
          { text: 'Copy Url Device', copy_text: { text: 'https://mybusiness.mosyle.com/#device_UDID-123' } },
        ],
      ],
    },
  });
  assert.equal(buildLostModeAlertMessage('Device', '', '', '  ').replyMarkup.inline_keyboard.length, 2);
  assert.equal(
    buildLostModeAlertMessage('Device', '', '', 'UDID 123').replyMarkup.inline_keyboard[2][0].url,
    'https://mybusiness.mosyle.com/#device_UDID%20123',
  );
});

test('classifies alert codes by their required prefixes', () => {
  assert.equal(getAlertType('LMS_DEVICE'), 'LMS');
  assert.equal(getAlertType('INS_PAYMENT'), 'INS');
  assert.equal(getAlertType('ins_payment'), 'INS');
  assert.equal(getAlertType('DFF_TEAM'), 'DFF');
  assert.equal(getAlertType('WF_CEO_APPROVED'), 'WF');
});

test('sends installment alerts within the configured range until principal and interest are paid', () => {
  const setting = { daysBeforeDue: 3, daysAfterDue: 7 };
  const unpaidRow = {
    dueDate: '2026-11-23',
    principal: 100,
    interest: 10,
    customerPaid: 50,
  };

  assert.equal(isInstallmentAlertDue(unpaidRow, '2026-11-20', setting), true);
  assert.equal(isInstallmentAlertDue({ ...unpaidRow, dueDate: '2026-11-24' }, '2026-11-20', setting), false);
  assert.equal(isInstallmentAlertDue({ ...unpaidRow, dueDate: '2026-11-13' }, '2026-11-20', setting), true);
  assert.equal(isInstallmentAlertDue({ ...unpaidRow, dueDate: '2026-11-12' }, '2026-11-20', setting), false);
  assert.equal(isInstallmentAlertDue({ ...unpaidRow, customerPaid: 110 }, '2026-11-20', setting), false);
});

test('installment milestone codes send only on their matching days and overdue alerts continue until paid', () => {
  const unpaidRow = {
    dueDate: '2026-11-23',
    principal: 100,
    interest: 10,
    customerPaid: 50,
  };
  const beforeSetting = { code: 'INS_BEFORE_DUE', daysBeforeDue: 3, daysAfterDue: 7 };
  const threeDaysSetting = { code: 'INS_BEFORE_DUE_3', daysBeforeDue: 3, daysAfterDue: 7 };
  const oneDaySetting = { code: 'INS_BEFORE_DUE_1', daysBeforeDue: 3, daysAfterDue: 7 };
  const dueDateSetting = { code: 'INS_DUE', daysBeforeDue: 3, daysAfterDue: 7 };
  const afterSetting = { code: 'INS_AFTER_DUE', daysBeforeDue: 3, daysAfterDue: 7 };

  assert.equal(isInstallmentAlertDue(unpaidRow, '2026-11-20', beforeSetting), true);
  assert.equal(isInstallmentAlertDue(unpaidRow, '2026-11-21', beforeSetting), false);
  assert.equal(isInstallmentAlertDue(unpaidRow, '2026-11-22', beforeSetting), true);
  assert.equal(isInstallmentAlertDue(unpaidRow, '2026-11-23', beforeSetting), true);
  assert.equal(isInstallmentAlertDue(unpaidRow, '2026-11-24', beforeSetting), false);
  assert.equal(isInstallmentAlertDue(unpaidRow, '2026-11-20', threeDaysSetting), true);
  assert.equal(isInstallmentAlertDue(unpaidRow, '2026-11-22', threeDaysSetting), false);
  assert.equal(isInstallmentAlertDue(unpaidRow, '2026-11-20', oneDaySetting), false);
  assert.equal(isInstallmentAlertDue(unpaidRow, '2026-11-22', oneDaySetting), true);
  assert.equal(isInstallmentAlertDue(unpaidRow, '2026-11-23', oneDaySetting), false);
  assert.equal(isInstallmentAlertDue(unpaidRow, '2026-11-22', dueDateSetting), false);
  assert.equal(isInstallmentAlertDue(unpaidRow, '2026-11-23', dueDateSetting), true);
  assert.equal(isInstallmentAlertDue(unpaidRow, '2026-11-24', dueDateSetting), false);
  assert.equal(isInstallmentAlertDue(unpaidRow, '2026-11-23', afterSetting), false);
  assert.equal(isInstallmentAlertDue(unpaidRow, '2026-11-24', afterSetting), true);
  assert.equal(isInstallmentAlertDue(unpaidRow, '2026-12-23', afterSetting), true);
  assert.equal(isInstallmentAlertDue({ ...unpaidRow, customerPaid: 110 }, '2026-12-23', afterSetting), false);
});

test('sends Day Off alerts on the configured lead day and start date', () => {
  const setting = { daysBeforeDayOff: 1, sendOnDayOffStart: true };

  assert.equal(isDayOffAlertDue('2026-11-21', '2026-11-20', setting), true);
  assert.equal(isDayOffAlertDue('2026-11-20', '2026-11-20', setting), true);
  assert.equal(isDayOffAlertDue('2026-11-22', '2026-11-20', setting), false);
  assert.equal(isDayOffAlertDue('2026-11-20', '2026-11-20', { ...setting, sendOnDayOffStart: false }), false);
});

test('renders known alert placeholders and leaves unknown tokens intact', () => {
  assert.equal(
    renderAlertDescription('Hello {name_en}; due {due_date}; no phone {phone}; {unknown}', {
      name_en: 'Sokha',
      due_date: '2026-11-20',
    }),
    'Hello Sokha; due 2026-11-20; no phone ; {unknown}',
  );
});

test('supports every requested Code Alert/Send placeholder', () => {
  const placeholders = [
    'name_km', 'name_en', 'customer_id', 'contract', 'brand', 'model', 'serial',
    'due_date', 'installment_no', 'amount_due', 'days_until_due', 'days_overdue',
    'member_name', 'dayoff_id', 'dayoff_from', 'dayoff_to', 'reason', 'phone',
    'performed_by', 'lost_mode_date',
    'workflow_event',
  ];
  const template = placeholders.map((placeholder) => `{${placeholder}}`).join('|');
  const values = Object.fromEntries(placeholders.map((placeholder) => [placeholder, placeholder]));

  assert.equal(renderAlertDescription(template, values), placeholders.join('|'));
});

test('schedules alerts at each Bot Send time in Cambodia time', () => {
  assert.equal(getNextBotSendAt('08:00', new Date('2026-11-20T00:00:00.000Z')).toISOString(), '2026-11-20T01:00:00.000Z');
  assert.equal(getNextBotSendAt('08:00', new Date('2026-11-20T02:00:00.000Z')).toISOString(), '2026-11-21T01:00:00.000Z');
});

test('schedules Now alerts for immediate delivery', () => {
  const now = new Date('2026-11-20T02:15:30.000Z');
  assert.equal(getNextBotSendAt('Now', now), now);
});

test('rejects invalid scheduler dates before querying alert data', async () => {
  await assert.rejects(
    runScheduledTelegramAlerts(new Date(Number.NaN)),
    /Telegram alert scheduler requires a valid Date/,
  );
});
