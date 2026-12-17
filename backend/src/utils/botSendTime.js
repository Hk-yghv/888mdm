import { isWorkflowAlertCode } from './workflowAlertCodes.js';

const SEND_TIME_PATTERN = /^(?:[01]\d|2[0-3]):[0-5]\d$/;

export function isValidBotSendTime(sendTime, code) {
  const isLostModeCode = typeof code === 'string'
    && code.trim().toUpperCase().startsWith('LMS_');
  return SEND_TIME_PATTERN.test(sendTime)
    || (sendTime === 'Now' && (isLostModeCode || isWorkflowAlertCode(code)));
}
