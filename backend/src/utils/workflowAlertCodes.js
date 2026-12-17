export const WORKFLOW_ALERT_CODES = Object.freeze({
  applicantSubmitted: 'WF_APPLICANT_SUBMITTED',
  ceoApproved: 'WF_CEO_APPROVED',
  deviceEnrolled: 'WF_DEVICE_ENROLLED',
  accountingDisbursed: 'WF_ACCOUNTING_DISBURSED',
  paymentScheduleSet: 'WF_PAYMENT_SCHEDULE_SET',
});

export const WORKFLOW_ALERT_CODE_SET = new Set(Object.values(WORKFLOW_ALERT_CODES));

export const WORKFLOW_ALERT_ACTIONS = Object.freeze({
  submit: WORKFLOW_ALERT_CODES.applicantSubmitted,
  approve: WORKFLOW_ALERT_CODES.ceoApproved,
  enrole: WORKFLOW_ALERT_CODES.deviceEnrolled,
  disburse: WORKFLOW_ALERT_CODES.accountingDisbursed,
  setSchedule: WORKFLOW_ALERT_CODES.paymentScheduleSet,
});

export const WORKFLOW_ALERT_LABELS = Object.freeze({
  [WORKFLOW_ALERT_CODES.applicantSubmitted]: 'Applicant contract submitted',
  [WORKFLOW_ALERT_CODES.ceoApproved]: 'CEO approved contract',
  [WORKFLOW_ALERT_CODES.deviceEnrolled]: 'Device enrolled',
  [WORKFLOW_ALERT_CODES.accountingDisbursed]: 'Accounting disbursed payment',
  [WORKFLOW_ALERT_CODES.paymentScheduleSet]: 'Payment schedule set',
});

export function isWorkflowAlertCode(code) {
  return WORKFLOW_ALERT_CODE_SET.has(String(code || '').trim().toUpperCase());
}
