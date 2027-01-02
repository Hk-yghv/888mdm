import test from 'node:test';
import assert from 'node:assert/strict';
import Account from '../models/Account.js';
import { getTenantContext } from './tenantContext.js';
import {
  createSessionToken,
  publicAccountSession,
  requireAccountAuth,
  verifySessionToken,
} from './accountAuth.js';

function createAuthenticatedRequest(method = 'GET', sessionId = 'active-session') {
  const account = {
    _id: 'account-all-subbrands',
    accountId: 'AC-ALL',
    name: 'Multi-Subbrand Account',
    username: '@multi-subbrand',
    brandId: 'brand-all-subbrands',
    subBrandIds: ['subbrand-one', 'subbrand-two'],
    authVersion: 0,
    activeSessions: [{
      sessionId,
      authVersion: 0,
      expiresAt: new Date(Date.now() + 60_000),
    }],
    isActive: true,
    isSuperAdmin: false,
  };
  const token = createSessionToken(account, sessionId);
  const headers = {
    origin: 'http://localhost:5173',
    'x-subbrand-id': 'all',
  };
  const req = {
    method,
    headers: { cookie: `mdm_session=${token}` },
    get: (name) => headers[name.toLowerCase()],
  };
  const res = {
    statusCode: 200,
    setHeader(name, value) {
      this.headers = { ...(this.headers || {}), [name]: value };
    },
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(body) {
      this.body = body;
      return this;
    },
  };
  return { account, req, res };
}

test('verifies signed Account sessions and rejects modified tokens', () => {
  const previousSecret = process.env.ACCOUNT_SESSION_SECRET;
  process.env.ACCOUNT_SESSION_SECRET = 'session-secret-for-tests-0123456789';
  try {
    const token = createSessionToken({ _id: '507f1f77bcf86cd799439011', authVersion: 3 });
    const payload = verifySessionToken(token);
    assert.equal(payload.sub, '507f1f77bcf86cd799439011');
    assert.equal(payload.version, 3);
    assert.equal(payload.sid, undefined);
    assert.equal(typeof payload.exp, 'number');
    assert.equal(
      verifySessionToken(createSessionToken({ _id: '507f1f77bcf86cd799439011', authVersion: 3 }, 'device-session')).sid,
      'device-session',
    );
    const [encodedPayload, signature] = token.split('.');
    const changedSignature = `${signature[0] === 'a' ? 'b' : 'a'}${signature.slice(1)}`;
    assert.equal(verifySessionToken(`${encodedPayload}.${changedSignature}`), null);
  } finally {
    if (previousSecret === undefined) delete process.env.ACCOUNT_SESSION_SECRET;
    else process.env.ACCOUNT_SESSION_SECRET = previousSecret;
  }
});

test('requires a configured session signing secret', () => {
  const previousSecret = process.env.ACCOUNT_SESSION_SECRET;
  delete process.env.ACCOUNT_SESSION_SECRET;
  try {
    assert.throws(
      () => createSessionToken({ _id: '507f1f77bcf86cd799439011' }),
      /ACCOUNT_SESSION_SECRET must be configured/,
    );
  } finally {
    if (previousSecret !== undefined) process.env.ACCOUNT_SESSION_SECRET = previousSecret;
  }
});

test('exposes all Brands and Subbrands in a protected Administrator session', () => {
  const brands = [{ _id: 'brand-1', name: 'First Brand' }, { _id: 'brand-2', name: 'Second Brand' }];
  const subBrands = [{ _id: 'subbrand-1', brandId: brands[0] }, { _id: 'subbrand-2', brandId: brands[1] }];
  const session = publicAccountSession({
    _id: 'account-1',
    accountId: 'AC-1',
    name: 'Administrator',
    username: '@administrator',
    isSuperAdmin: true,
    brands,
    subBrands,
  });

  assert.equal(session.account.isSuperAdmin, true);
  assert.equal(session.brand, brands[0]);
  assert.deepEqual(session.brands, brands);
  assert.deepEqual(session.subBrands, subBrands);
});

test('includes the Account page permissions in its session shape', () => {
  const permissions = { '/dashboard': { read: true }, '/settings/account/list': { read: false } };
  const session = publicAccountSession({
    _id: 'account-2',
    accountId: 'AC-2',
    name: 'Restricted Account',
    username: '@restricted',
    permissions,
    defaultPage: '/customer',
  });

  assert.deepEqual(session.account.permissions, permissions);
  assert.equal(session.account.defaultPage, '/customer');
});

test('requires the configured frontend Origin for authenticated API requests', async () => {
  const previousOrigin = process.env.FRONTEND_ORIGIN;
  const previousStaffOrigin = process.env.STAFF_SYSTEM_ORIGIN;
  process.env.FRONTEND_ORIGIN = 'https://sys-888.houv.online';
  process.env.STAFF_SYSTEM_ORIGIN = 'https://staff-888.houv.online';

  function createResponse() {
    return {
      statusCode: 200,
      status(code) {
        this.statusCode = code;
        return this;
      },
      json(body) {
        this.body = body;
        return this;
      },
    };
  }

  try {
    for (const origin of [undefined, 'https://other.example']) {
      const req = {
        headers: {},
        get: (name) => (name === 'origin' ? origin : undefined),
      };
      const res = createResponse();
      await requireAccountAuth(req, res, () => assert.fail('Unexpectedly allowed an invalid Origin'));
      assert.equal(res.statusCode, 403);
      assert.match(res.body.message, /STAFF_SYSTEM_ORIGIN/);
    }

    for (const origin of ['https://sys-888.houv.online', 'https://staff-888.houv.online']) {
      const req = {
        headers: {},
        get: (name) => (name === 'origin' ? origin : undefined),
      };
      const res = createResponse();
      await requireAccountAuth(req, res, () => assert.fail('Unexpectedly authenticated without a session'));
      assert.equal(res.statusCode, 401);
    }
  } finally {
    if (previousOrigin === undefined) delete process.env.FRONTEND_ORIGIN;
    else process.env.FRONTEND_ORIGIN = previousOrigin;
    if (previousStaffOrigin === undefined) delete process.env.STAFF_SYSTEM_ORIGIN;
    else process.env.STAFF_SYSTEM_ORIGIN = previousStaffOrigin;
  }
});

test('allows image embedding only from an allowed frontend referrer and still requires a session', async () => {
  const previousOrigin = process.env.FRONTEND_ORIGIN;
  const previousStaffOrigin = process.env.STAFF_SYSTEM_ORIGIN;
  process.env.FRONTEND_ORIGIN = 'https://sys-888.houv.online';
  process.env.STAFF_SYSTEM_ORIGIN = 'https://staff-888.houv.online';

  try {
    const cases = [
      {
        referer: 'https://sys-888.houv.online/installment/history_payment/histroy_list',
        destination: 'image',
        expectedStatus: 401,
      },
      {
        referer: 'https://sys-888.houv.online/installment/history_payment/histroy_list',
        destination: 'document',
        expectedStatus: 403,
      },
      {
        referer: 'https://other.example/page',
        destination: 'image',
        expectedStatus: 403,
      },
      {
        referer: undefined,
        destination: 'image',
        expectedStatus: 403,
      },
    ];

    for (const { referer, destination, expectedStatus } of cases) {
      const headers = {
        referer,
        'sec-fetch-dest': destination,
      };
      const req = {
        method: 'GET',
        originalUrl: '/api/contracts/0123456789abcdef01234567/history-image/0123456789abcdef',
        headers: {},
        get: (name) => headers[name.toLowerCase()],
      };
      const res = {
        statusCode: 200,
        status(code) {
          this.statusCode = code;
          return this;
        },
        json(body) {
          this.body = body;
          return this;
        },
      };

      await requireAccountAuth(req, res, () => assert.fail('Unexpectedly authenticated without a session'));
      assert.equal(res.statusCode, expectedStatus);
    }
  } finally {
    if (previousOrigin === undefined) delete process.env.FRONTEND_ORIGIN;
    else process.env.FRONTEND_ORIGIN = previousOrigin;
    if (previousStaffOrigin === undefined) delete process.env.STAFF_SYSTEM_ORIGIN;
    else process.env.STAFF_SYSTEM_ORIGIN = previousStaffOrigin;
  }
});

test('allows the local staff app Origin when no staff origin is configured', async () => {
  const previousStaffOrigin = process.env.STAFF_SYSTEM_ORIGIN;
  const previousNodeEnv = process.env.NODE_ENV;
  delete process.env.STAFF_SYSTEM_ORIGIN;
  process.env.NODE_ENV = 'development';

  try {
    for (const origin of ['http://localhost:5176', 'http://127.0.0.1:5176']) {
      const req = {
        headers: {},
        get: (name) => (name === 'origin' ? origin : undefined),
      };
      const res = {
        statusCode: 200,
        json(body) {
          this.body = body;
          return this;
        },
        status(code) {
          this.statusCode = code;
          return this;
        },
      };
      await requireAccountAuth(req, res, () => assert.fail('Unexpectedly authenticated without a session'));
      assert.equal(res.statusCode, 401);
    }
  } finally {
    if (previousStaffOrigin === undefined) delete process.env.STAFF_SYSTEM_ORIGIN;
    else process.env.STAFF_SYSTEM_ORIGIN = previousStaffOrigin;
    if (previousNodeEnv === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = previousNodeEnv;
  }
});

test('allows All-Subbrand reads only across Subbrands assigned to the Account', async (t) => {
  const previousSecret = process.env.ACCOUNT_SESSION_SECRET;
  process.env.ACCOUNT_SESSION_SECRET = 'session-secret-for-tests-0123456789';
  const { account, req, res } = createAuthenticatedRequest();
  t.mock.method(Account, 'findById', () => ({
    select: () => ({ lean: async () => account }),
  }));
  let context;

  try {
    await requireAccountAuth(req, res, () => {
      context = getTenantContext();
    });
  } finally {
    if (previousSecret === undefined) delete process.env.ACCOUNT_SESSION_SECRET;
    else process.env.ACCOUNT_SESSION_SECRET = previousSecret;
  }

  assert.equal(req.allSubBrands, true);
  assert.equal(req.subBrandId, 'subbrand-one');
  assert.equal(res.statusCode, 200);
  assert.deepEqual(context.availableSubBrandIds, ['subbrand-one', 'subbrand-two']);
  assert.equal(context.allSubBrands, true);
  assert.equal(context.brandId, 'brand-all-subbrands');
});

test('rejects a session token after its Account auth version has changed', async (t) => {
  const previousSecret = process.env.ACCOUNT_SESSION_SECRET;
  process.env.ACCOUNT_SESSION_SECRET = 'session-secret-for-tests-0123456789';
  const { account, req, res } = createAuthenticatedRequest();
  account.authVersion += 1;
  t.mock.method(Account, 'findById', () => ({
    select: () => ({ lean: async () => account }),
  }));
  let nextCalled = false;

  try {
    await requireAccountAuth(req, res, () => {
      nextCalled = true;
    });
  } finally {
    if (previousSecret === undefined) delete process.env.ACCOUNT_SESSION_SECRET;
    else process.env.ACCOUNT_SESSION_SECRET = previousSecret;
  }

  assert.equal(res.statusCode, 401);
  assert.match(res.headers['Set-Cookie'], /Max-Age=0/);
  assert.equal(nextCalled, false);
});

test('rejects a signed session that was evicted from the Account device limit', async (t) => {
  const previousSecret = process.env.ACCOUNT_SESSION_SECRET;
  process.env.ACCOUNT_SESSION_SECRET = 'session-secret-for-tests-0123456789';
  const { account, req, res } = createAuthenticatedRequest();
  account.activeSessions = [];
  t.mock.method(Account, 'findById', () => ({
    select: () => ({ lean: async () => account }),
  }));
  let nextCalled = false;

  try {
    await requireAccountAuth(req, res, () => {
      nextCalled = true;
    });
  } finally {
    if (previousSecret === undefined) delete process.env.ACCOUNT_SESSION_SECRET;
    else process.env.ACCOUNT_SESSION_SECRET = previousSecret;
  }

  assert.equal(res.statusCode, 401);
  assert.match(res.headers['Set-Cookie'], /Max-Age=0/);
  assert.equal(nextCalled, false);
});

test('rejects the oldest signed session when the configured device limit is lowered', async (t) => {
  const previousSecret = process.env.ACCOUNT_SESSION_SECRET;
  process.env.ACCOUNT_SESSION_SECRET = 'session-secret-for-tests-0123456789';
  const { account, req, res } = createAuthenticatedRequest('GET', 'old-session');
  account.maxDeviceSessions = 1;
  account.activeSessions = [
    { sessionId: 'old-session', authVersion: 0, expiresAt: new Date(Date.now() + 60_000) },
    { sessionId: 'new-session', authVersion: 0, expiresAt: new Date(Date.now() + 60_000) },
  ];
  t.mock.method(Account, 'findById', () => ({
    select: () => ({ lean: async () => account }),
  }));
  let nextCalled = false;

  try {
    await requireAccountAuth(req, res, () => {
      nextCalled = true;
    });
  } finally {
    if (previousSecret === undefined) delete process.env.ACCOUNT_SESSION_SECRET;
    else process.env.ACCOUNT_SESSION_SECRET = previousSecret;
  }

  assert.equal(res.statusCode, 401);
  assert.match(res.headers['Set-Cookie'], /Max-Age=0/);
  assert.equal(nextCalled, false);
});

test('rejects writes while All-Subbrand scope is selected', async (t) => {
  const previousSecret = process.env.ACCOUNT_SESSION_SECRET;
  process.env.ACCOUNT_SESSION_SECRET = 'session-secret-for-tests-0123456789';
  const { account, req, res } = createAuthenticatedRequest('POST');
  t.mock.method(Account, 'findById', () => ({
    select: () => ({ lean: async () => account }),
  }));
  let nextCalled = false;

  try {
    await requireAccountAuth(req, res, () => {
      nextCalled = true;
    });
  } finally {
    if (previousSecret === undefined) delete process.env.ACCOUNT_SESSION_SECRET;
    else process.env.ACCOUNT_SESSION_SECRET = previousSecret;
  }

  assert.equal(res.statusCode, 409);
  assert.equal(res.body.message, 'Select a specific Subbrand before making changes');
  assert.equal(nextCalled, false);
});
