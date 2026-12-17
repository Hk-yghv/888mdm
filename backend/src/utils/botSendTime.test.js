import test from 'node:test';
import assert from 'node:assert/strict';
import { isValidBotSendTime } from './botSendTime.js';

test('allows Now for LMS and configured workflow alerts only', () => {
  assert.equal(isValidBotSendTime('Now', 'LMS_DEVICE'), true);
  assert.equal(isValidBotSendTime('Now', 'WF_CEO_APPROVED'), true);
  assert.equal(isValidBotSendTime('Now', 'WF_UNKNOWN'), false);
  assert.equal(isValidBotSendTime('Now', 'ins_payment'), false);
  assert.equal(isValidBotSendTime('Now', 'DFF_TEAM'), false);
  assert.equal(isValidBotSendTime('08:00', 'INS_PAYMENT'), true);
  assert.equal(isValidBotSendTime('24:00', 'LMS_DEVICE'), false);
});
