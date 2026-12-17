import test from 'node:test';
import assert from 'node:assert/strict';
import {
  isWorkflowAlertCode,
  WORKFLOW_ALERT_ACTIONS,
  WORKFLOW_ALERT_CODES,
} from './workflowAlertCodes.js';

test('maps each contract workflow transition to one supported alert code', () => {
  assert.deepEqual(WORKFLOW_ALERT_ACTIONS, {
    submit: 'WF_APPLICANT_SUBMITTED',
    approve: 'WF_CEO_APPROVED',
    enrole: 'WF_DEVICE_ENROLLED',
    disburse: 'WF_ACCOUNTING_DISBURSED',
    setSchedule: 'WF_PAYMENT_SCHEDULE_SET',
  });
  assert.deepEqual(Object.values(WORKFLOW_ALERT_CODES), Object.values(WORKFLOW_ALERT_ACTIONS));
});

test('accepts only supported workflow alert codes case-insensitively', () => {
  assert.equal(isWorkflowAlertCode('wf_ceo_approved'), true);
  assert.equal(isWorkflowAlertCode('WF_UNKNOWN'), false);
  assert.equal(isWorkflowAlertCode('LMS_DEVICE'), false);
});
