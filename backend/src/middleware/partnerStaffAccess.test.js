import test from 'node:test';
import assert from 'node:assert/strict';
import {
  requirePartnerStaffCollectionRoot,
  requirePartnerStaffEventRecordRead,
  requirePartnerStaffPageRead,
  requirePartnerStaffReadOnly,
} from './partnerStaffAccess.js';

function createResponse() {
  return {
    statusCode: 200,
    headers: {},
    status(code) {
      this.statusCode = code;
      return this;
    },
    set(name, value) {
      this.headers[name] = value;
      return this;
    },
    json(body) {
      this.body = body;
      return this;
    },
  };
}

test('allows pages with a matching read permission and unrestricted accounts', () => {
  for (const req of [
    {
      isSuperAdmin: false,
      account: { permissions: { '/dashboard': { read: true } } },
      get: () => '/dashboard',
    },
    {
      isSuperAdmin: true,
      account: { permissions: {} },
      get: () => '/report/stock-pawn/list',
    },
    {
      isSuperAdmin: false,
      account: { permissions: {} },
      get: () => '/report/lost-unlost/list',
    },
    {
      isSuperAdmin: false,
      account: {
        permissions: { '/team/organizational-chart/list': { read: true } },
      },
      get: () => '/team/organizational-chart/list',
    },
    {
      isSuperAdmin: false,
      account: {
        permissions: { '/data_management/event_management': { read: true } },
      },
      get: () => '/data_management/event_management',
    },
    {
      isSuperAdmin: false,
      account: { permissions: { '/settings/cambodia_geographical_list/list': { read: true } } },
      get: () => '/settings/cambodia_geographical_list/list',
    },
    {
      isSuperAdmin: false,
      account: { permissions: { '/settings/product_device/list': { read: true } } },
      get: () => '/settings/product_device/list',
    },
    {
      isSuperAdmin: false,
      account: { permissions: { '/settings/check_color/list': { read: true } } },
      get: () => '/settings/check_color/list',
    },
    {
      isSuperAdmin: false,
      account: { permissions: { '/calculate/schedule': { read: true } } },
      get: () => '/calculate/schedule',
    },
  ]) {
    let passed = false;
    requirePartnerStaffPageRead(req, createResponse(), () => { passed = true; });
    assert.equal(passed, true);
  }
});

test('rejects unknown pages and pages without read permission', () => {
  for (const req of [
    { isSuperAdmin: false, account: { permissions: {} }, get: () => '/accounting/transactions' },
    {
      isSuperAdmin: false,
      account: { permissions: { '/report/paid-redeem-renew/list': { read: false } } },
      get: () => '/report/paid-redeem-renew/list',
    },
  ]) {
    const res = createResponse();
    requirePartnerStaffPageRead(req, res, () => assert.fail('Unexpectedly allowed staff page access'));
    assert.equal(res.statusCode, 403);
  }
});

test('records the authorized staff page for downstream read-only data checks', () => {
  const req = {
    isSuperAdmin: false,
    account: { permissions: { '/dashboard': { read: true } } },
    get: () => '/dashboard',
  };
  requirePartnerStaffPageRead(req, createResponse(), () => {});
  assert.equal(req.partnerStaffPage, '/dashboard');
});

test('allows Check Color access through the legacy Product/Device Color tab permission', () => {
  const req = {
    isSuperAdmin: false,
    account: {
      permissions: {
        '/settings/product_device/list': { read: true },
        '/settings/product_device/list::tab:color': { read: true },
      },
    },
    get: () => '/settings/check_color/list',
  };
  let passed = false;
  requirePartnerStaffPageRead(req, createResponse(), () => { passed = true; });
  assert.equal(passed, true);
  assert.equal(req.partnerStaffPage, '/settings/check_color/list');
});

test('allows only read-only HTTP methods', () => {
  for (const method of ['GET', 'HEAD', 'OPTIONS']) {
    let passed = false;
    requirePartnerStaffReadOnly({ method }, createResponse(), () => { passed = true; });
    assert.equal(passed, true);
  }

  const res = createResponse();
  requirePartnerStaffReadOnly({ method: 'POST' }, res, () => assert.fail('Unexpectedly allowed a write'));
  assert.equal(res.statusCode, 405);
  assert.equal(res.headers.Allow, 'GET, HEAD, OPTIONS');
});

test('limits staff collection reads to the list endpoint', () => {
  let passed = false;
  requirePartnerStaffCollectionRoot({ path: '/' }, createResponse(), () => { passed = true; });
  assert.equal(passed, true);

  const res = createResponse();
  requirePartnerStaffCollectionRoot({ path: '/customer/123' }, res, () => {
    assert.fail('Unexpectedly allowed a non-list endpoint');
  });
  assert.equal(res.statusCode, 404);
});

test('allows event record list and detail reads', () => {
  for (const path of ['/', '/record-123']) {
    let passed = false;
    requirePartnerStaffEventRecordRead({ path }, createResponse(), () => { passed = true; });
    assert.equal(passed, true);
  }

  const res = createResponse();
  requirePartnerStaffEventRecordRead({ path: '/record-123/details' }, res, () => {
    assert.fail('Unexpectedly allowed an event detail subroute');
  });
  assert.equal(res.statusCode, 404);
});
