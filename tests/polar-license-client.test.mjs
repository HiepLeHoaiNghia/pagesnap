import test from 'node:test';
import assert from 'node:assert/strict';
import {
  POLAR_ERROR_CODES,
  PolarLicenseError,
  createMemoryStorageAdapter,
  createPolarLicenseClient,
  maskLicenseKey
} from '../src/shared/polar-license-client.js';

const DAY_MS = 24 * 60 * 60 * 1000;

function makeJsonResponse(status, body) {
  return {
    ok: status >= 200 && status < 300,
    status,
    async text() {
      return body === null || body === undefined ? '' : JSON.stringify(body);
    }
  };
}

test('activateLicense activates cleanly, persists state, and sends no Authorization header', async () => {
  const storage = createMemoryStorageAdapter();
  let currentNow = 1_700_000_000_000;
  const calls = [];

  const client = createPolarLicenseClient({
    organizationId: 'org_public_demo_123',
    storage,
    now: () => currentNow,
    fetchImpl: async (url, init) => {
      calls.push({ url, init, body: JSON.parse(init.body) });
      return makeJsonResponse(200, {
        id: 'act_001',
        license_key_id: 'lk_001',
        label: 'Test Browser',
        license_key: {
          id: 'lk_001',
          status: 'granted',
          key: 'PSPRO-AAAA-BBBB-1234',
          expires_at: null
        }
      });
    }
  });

  const res = await client.activateLicense('  PSPRO-AAAA-BBBB-1234  ', 'Test Browser');
  assert.equal(res.ok, true);
  assert.equal(res.active, true);
  assert.equal(res.error, null);
  assert.equal(res.license.activationId, 'act_001');
  assert.equal(res.license.lastValidatedAt, currentNow);
  assert.equal(await client.isProActive(), true);

  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, 'https://api.polar.sh/v1/customer-portal/license-keys/activate');
  assert.equal(calls[0].init.method, 'POST');
  assert.equal(calls[0].init.headers.Authorization, undefined);
  assert.equal(calls[0].init.headers.authorization, undefined);
  assert.deepEqual(calls[0].body, {
    key: 'PSPRO-AAAA-BBBB-1234',
    organization_id: 'org_public_demo_123',
    label: 'Test Browser'
  });
});

test('validateLicense succeeds and updates lastValidatedAt timestamp', async () => {
  const storage = createMemoryStorageAdapter();
  let currentNow = 1_700_000_000_000;

  const client = createPolarLicenseClient({
    organizationId: 'org_public_demo_123',
    storage,
    now: () => currentNow,
    fetchImpl: async (url) => {
      if (url.endsWith('/activate')) {
        return makeJsonResponse(200, {
          id: 'act_002',
          license_key: { status: 'granted', key: 'PSPRO-VALID-KEY-9999', expires_at: null }
        });
      }
      return makeJsonResponse(200, {
        id: 'lk_002',
        status: 'granted',
        key: 'PSPRO-VALID-KEY-9999',
        expires_at: null,
        activation: { id: 'act_002' }
      });
    }
  });

  await client.activateLicense('PSPRO-VALID-KEY-9999');
  currentNow += 2 * DAY_MS;

  const val = await client.validateLicense();
  assert.equal(val.ok, true);
  assert.equal(val.active, true);
  assert.equal(val.offlineGrace, false);
  assert.equal(val.license.lastValidatedAt, currentNow);
  assert.equal(await client.isProActive(), true);
});

test('invalid key returns INVALID_KEY on HTTP 404 and blank key fails locally without fetch', async () => {
  const storage = createMemoryStorageAdapter();
  let fetchCount = 0;

  const client = createPolarLicenseClient({
    organizationId: 'org_public_demo_123',
    storage,
    fetchImpl: async () => {
      fetchCount += 1;
      return makeJsonResponse(404, { detail: 'License key not found.' });
    }
  });

  const blankRes = await client.activateLicense('   ');
  assert.equal(blankRes.ok, false);
  assert.equal(blankRes.active, false);
  assert.equal(blankRes.error.code, POLAR_ERROR_CODES.INVALID_KEY);
  assert.equal(fetchCount, 0);

  const notFoundRes = await client.activateLicense('PSPRO-DOES-NOT-EXIST');
  assert.equal(notFoundRes.ok, false);
  assert.equal(notFoundRes.active, false);
  assert.ok(notFoundRes.error instanceof PolarLicenseError);
  assert.equal(notFoundRes.error.code, POLAR_ERROR_CODES.INVALID_KEY);
  assert.equal(notFoundRes.error.httpStatus, 404);
  assert.equal(await client.isProActive(), false);
});

test('revoked or expired license status locks Pro cleanly', async () => {
  const storage = createMemoryStorageAdapter();
  let currentNow = 1_700_000_000_000;
  let serverStatus = 'granted';
  let serverExpiresAt = null;

  const client = createPolarLicenseClient({
    organizationId: 'org_public_demo_123',
    storage,
    now: () => currentNow,
    fetchImpl: async (url) => {
      if (url.endsWith('/activate')) {
        return makeJsonResponse(200, {
          id: 'act_rev_1',
          license_key: { status: 'granted', key: 'PSPRO-REVOKABLE-1111', expires_at: null }
        });
      }
      return makeJsonResponse(200, {
        id: 'lk_rev_1',
        status: serverStatus,
        key: 'PSPRO-REVOKABLE-1111',
        expires_at: serverExpiresAt
      });
    }
  });

  await client.activateLicense('PSPRO-REVOKABLE-1111');
  assert.equal(await client.isProActive(), true);

  // Server revokes the license
  serverStatus = 'revoked';
  const revokedRes = await client.validateLicense();
  assert.equal(revokedRes.ok, false);
  assert.equal(revokedRes.active, false);
  assert.equal(revokedRes.error.code, POLAR_ERROR_CODES.EXPIRED_OR_REVOKED);
  assert.equal(await client.isProActive(), false);

  // Re-activate then test expired expires_at
  serverStatus = 'granted';
  serverExpiresAt = new Date(currentNow - 60_000).toISOString();
  await client.activateLicense('PSPRO-REVOKABLE-1111');
  const expiredRes = await client.validateLicense();
  assert.equal(expiredRes.ok, false);
  assert.equal(expiredRes.active, false);
  assert.equal(expiredRes.error.code, POLAR_ERROR_CODES.EXPIRED_OR_REVOKED);
  assert.equal(await client.isProActive(), false);
});

test('activation limit reached classifies as ACTIVATION_LIMIT_REACHED with helpful message', async () => {
  const storage = createMemoryStorageAdapter();

  const client = createPolarLicenseClient({
    organizationId: 'org_public_demo_123',
    storage,
    fetchImpl: async () =>
      makeJsonResponse(403, {
        detail: 'License key activation limit has been reached.'
      })
  });

  const res = await client.activateLicense('PSPRO-FULL-SEATS-2222');
  assert.equal(res.ok, false);
  assert.equal(res.active, false);
  assert.equal(res.error.code, POLAR_ERROR_CODES.ACTIVATION_LIMIT_REACHED);
  assert.match(res.error.message, /activation limit/i);
  assert.match(res.error.message, /deactivate/i);
  assert.equal(await client.isProActive(), false);
});

test('offline within 7 days is allowed via grace window; offline > 7 days locks Pro', async () => {
  const storage = createMemoryStorageAdapter();
  let currentNow = 1_700_000_000_000;
  let online = true;

  const client = createPolarLicenseClient({
    organizationId: 'org_public_demo_123',
    storage,
    offlineGraceMs: 7 * DAY_MS,
    now: () => currentNow,
    fetchImpl: async (url) => {
      if (!online) {
        throw new TypeError('Failed to fetch');
      }
      if (url.endsWith('/activate')) {
        return makeJsonResponse(200, {
          id: 'act_off_1',
          license_key: { status: 'granted', key: 'PSPRO-OFFLINE-7777', expires_at: null }
        });
      }
      return makeJsonResponse(200, {
        id: 'lk_off_1',
        status: 'granted',
        key: 'PSPRO-OFFLINE-7777',
        expires_at: null
      });
    }
  });

  await client.activateLicense('PSPRO-OFFLINE-7777');
  assert.equal(await client.isProActive(), true);

  // Go offline for 6 days and 23 hours -> still within 7-day grace window
  online = false;
  currentNow += 7 * DAY_MS - 60 * 60 * 1000;
  const withinGrace = await client.validateLicense();
  assert.equal(withinGrace.ok, true);
  assert.equal(withinGrace.active, true);
  assert.equal(withinGrace.offlineGrace, true);
  assert.ok(withinGrace.graceRemainingMs > 0);
  assert.equal(await client.isProActive(), true);

  // Advance past 7 days + 1ms -> offline grace expired, Pro locks cleanly
  currentNow += 60 * 60 * 1000 + 1;
  const expiredGrace = await client.validateLicense();
  assert.equal(expiredGrace.ok, false);
  assert.equal(expiredGrace.active, false);
  assert.equal(expiredGrace.error.code, POLAR_ERROR_CODES.OFFLINE_GRACE_EXPIRED);
  assert.equal(await client.isProActive(), false);

  const proStatus = await client.getProStatus();
  assert.equal(proStatus.active, false);
  assert.equal(proStatus.reason, POLAR_ERROR_CODES.OFFLINE_GRACE_EXPIRED);
});

test('deactivateLicense calls portal /deactivate, clears local storage, and locks Pro', async () => {
  const storage = createMemoryStorageAdapter();
  const endpoints = [];

  const client = createPolarLicenseClient({
    organizationId: 'org_public_demo_123',
    storage,
    fetchImpl: async (url) => {
      endpoints.push(url);
      if (url.endsWith('/activate')) {
        return makeJsonResponse(200, {
          id: 'act_deact_1',
          license_key: { status: 'granted', key: 'PSPRO-DEACT-3333', expires_at: null }
        });
      }
      return makeJsonResponse(204, null);
    }
  });

  await client.activateLicense('PSPRO-DEACT-3333');
  assert.equal(await client.isProActive(), true);

  const res = await client.deactivateLicense();
  assert.equal(res.ok, true);
  assert.equal(res.active, false);
  assert.equal(await client.getStoredLicense(), null);
  assert.equal(await client.isProActive(), false);
  assert.equal(endpoints[1], 'https://api.polar.sh/v1/customer-portal/license-keys/deactivate');
});

test('offline validation still locks Pro if stored expiresAt already passed within 7 days', async () => {
  let currentNow = 1_700_000_000_000;
  const expiresSoon = new Date(currentNow + 2 * DAY_MS).toISOString();
  const storage = createMemoryStorageAdapter();
  let online = true;

  const client = createPolarLicenseClient({
    organizationId: 'org_public_demo_123',
    storage,
    now: () => currentNow,
    fetchImpl: async () => {
      if (!online) throw new TypeError('Offline');
      return makeJsonResponse(200, {
        id: 'act_exp_1',
        license_key: { status: 'granted', key: 'PSPRO-EXPIRES-SOON', expires_at: expiresSoon }
      });
    }
  });

  await client.activateLicense('PSPRO-EXPIRES-SOON');
  assert.equal(await client.isProActive(), true);

  online = false;
  currentNow += 3 * DAY_MS; // Within 7-day grace, but past expiresAt
  const res = await client.validateLicense();
  assert.equal(res.ok, false);
  assert.equal(res.active, false);
  assert.equal(res.error.code, POLAR_ERROR_CODES.EXPIRED_OR_REVOKED);
  assert.equal(await client.isProActive(), false);
});

test('maskLicenseKey hides middle characters safely', () => {
  assert.equal(maskLicenseKey('PSPRO-1234-5678-ABCD'), 'PSPR-****-ABCD');
  assert.equal(maskLicenseKey('SHORT'), '****');
  assert.equal(maskLicenseKey(''), '');
});
