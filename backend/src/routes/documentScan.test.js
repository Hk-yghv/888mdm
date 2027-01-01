import test from 'node:test';
import assert from 'node:assert/strict';
import { requireApplicantScanPermission } from './documentScan.js';

function createResponse() {
  return {
    statusCode: 200,
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(payload) {
      this.body = payload;
      return this;
    },
  };
}

test('restricts document scanning to Applicant create permission or SuperAdmin', () => {
  const authorizedResponse = createResponse();
  let wasAuthorized = false;
  requireApplicantScanPermission({
    isSuperAdmin: false,
    account: {
      permissions: {
        '/contract/applicant/applicant_create': { read: true, create: true },
      },
    },
  }, authorizedResponse, () => { wasAuthorized = true; });
  assert.equal(wasAuthorized, true);

  const deniedResponse = createResponse();
  let wasDeniedAuthorized = false;
  requireApplicantScanPermission({
    isSuperAdmin: false,
    account: { permissions: { '/contract/applicant/applicant_list': { read: true } } },
  }, deniedResponse, () => { wasDeniedAuthorized = true; });
  assert.equal(wasDeniedAuthorized, false);
  assert.equal(deniedResponse.statusCode, 403);

  const superAdminResponse = createResponse();
  let superAdminWasAuthorized = false;
  requireApplicantScanPermission({
    isSuperAdmin: true,
    account: { permissions: {} },
  }, superAdminResponse, () => { superAdminWasAuthorized = true; });
  assert.equal(superAdminWasAuthorized, true);
});
