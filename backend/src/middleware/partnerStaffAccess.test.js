import test from 'node:test';
import assert from 'node:assert/strict';
import {
  requirePartnerStaffCollectionRoot,
  requirePartnerStaffDailyReportAction,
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
      account: { permissions: { '/report/customer-late/list': { read: true } } },
      get: () => '/report/customer-late/list',
    },
    {
      isSuperAdmin: false,
      account: { permissions: { '/report/installment/list': { read: true } } },
      get: () => '/report/installment/list',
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

test('allows staff Daily Report writes only when the matching tab action is granted', () => {
  const page = '/data_management/report_daily';
  for (const [method, type, action] of [
    ['POST', 'stock', 'create'],
    ['PUT', 'redeem', 'edit'],
    ['DELETE', 'lostUnlost', 'delete'],
  ]) {
    const permissions = {
      [page]: { read: true },
      [`${page}::tab:${type}`]: { read: true, [action]: true },
    };
    const req = {
      method,
      partnerStaffPage: page,
      account: { permissions },
      body: method === 'DELETE' ? undefined : { type },
      query: method === 'DELETE' ? { type } : {},
    };
    let passed = false;
    requirePartnerStaffDailyReportAction(req, createResponse(), () => { passed = true; });
    assert.equal(passed, true, `${method} should be allowed for ${type}`);
  }
});

test('rejects staff Daily Report writes without matching page, tab, and action permissions', () => {
  const page = '/data_management/report_daily';
  for (const req of [
    {
      method: 'POST',
      partnerStaffPage: '/dashboard',
      body: { type: 'stock' },
      account: { permissions: {} },
    },
    {
      method: 'POST',
      partnerStaffPage: page,
      body: { type: 'stock' },
      account: { permissions: { [page]: { read: true } } },
    },
    {
      method: 'POST',
      partnerStaffPage: page,
      body: { type: 'stock' },
      account: {
        permissions: {
          [page]: { read: true },
          [`${page}::tab:stock`]: { read: true, edit: true },
        },
      },
    },
    {
      method: 'DELETE',
      partnerStaffPage: page,
      query: { type: 'stock' },
      account: {
        permissions: {
          [page]: { read: true },
          [`${page}::tab:stock`]: { read: true, create: true, edit: true },
        },
      },
    },
    {
      method: 'POST',
      partnerStaffPage: page,
      body: { type: 'unknown' },
      account: { permissions: {} },
    },
  ]) {
    const res = createResponse();
    requirePartnerStaffDailyReportAction(req, res, () => {
      assert.fail('Unexpectedly allowed a Daily Report operation');
    });
    assert.ok([400, 403].includes(res.statusCode));
  }
});

test('keeps unsupported partner staff Daily Report methods blocked', () => {
  const res = createResponse();
  requirePartnerStaffDailyReportAction({
    method: 'PATCH',
    partnerStaffPage: '/data_management/report_daily',
    account: { permissions: {} },
  }, res, () => assert.fail('Unexpectedly allowed a Daily Report operation'));
  assert.equal(res.statusCode, 405);
  assert.equal(res.headers.Allow, 'GET, HEAD, OPTIONS, POST, PUT, DELETE');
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
