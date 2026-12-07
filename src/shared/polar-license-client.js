/**
 * Zero-dependency, reusable Polar.sh Customer Portal License Key client.
 *
 * Uses only public Customer Portal endpoints:
 *   POST /v1/customer-portal/license-keys/activate
 *   POST /v1/customer-portal/license-keys/validate
 *   POST /v1/customer-portal/license-keys/deactivate
 *
 * Supports chrome.storage.local persistence with an injectable storage adapter
 * fallback for unit tests and non-extension environments, plus a 7-day offline
 * grace window anchored to `lastValidatedAt`.
 */

import { POLAR_CONFIG } from './polar-config.js';

export const POLAR_ERROR_CODES = Object.freeze({
  INVALID_KEY: 'INVALID_KEY',
  EXPIRED_OR_REVOKED: 'EXPIRED_OR_REVOKED',
  ACTIVATION_LIMIT_REACHED: 'ACTIVATION_LIMIT_REACHED',
  OFFLINE_GRACE_EXPIRED: 'OFFLINE_GRACE_EXPIRED',
  NETWORK_ERROR: 'NETWORK_ERROR'
});

const DEFAULT_ERROR_MESSAGES = Object.freeze({
  [POLAR_ERROR_CODES.INVALID_KEY]:
    'License key is invalid or was not found. Double-check the key and try again.',
  [POLAR_ERROR_CODES.EXPIRED_OR_REVOKED]:
    'This license key has expired or been revoked. Pro features have been locked.',
  [POLAR_ERROR_CODES.ACTIVATION_LIMIT_REACHED]:
    'Activation limit reached for this license key. Deactivate an unused device or manage seats in your Polar Customer Portal.',
  [POLAR_ERROR_CODES.OFFLINE_GRACE_EXPIRED]:
    'Offline grace period (7 days) has expired. Connect to the internet and re-validate your license to continue using Pro features.',
  [POLAR_ERROR_CODES.NETWORK_ERROR]:
    'Unable to reach the Polar license server. Check your internet connection and try again.'
});

export class PolarLicenseError extends Error {
  /**
   * @param {string} code
   * @param {string} [message]
   * @param {{ httpStatus?: number|null, retryable?: boolean, details?: unknown }} [meta]
   */
  constructor(code, message, meta = {}) {
    const resolvedCode = Object.values(POLAR_ERROR_CODES).includes(code)
      ? code
      : POLAR_ERROR_CODES.NETWORK_ERROR;
    super(message || DEFAULT_ERROR_MESSAGES[resolvedCode]);
    this.name = 'PolarLicenseError';
    this.code = resolvedCode;
    this.httpStatus = meta.httpStatus ?? null;
    this.retryable = Boolean(meta.retryable);
    this.details = meta.details ?? null;
  }
}

/**
 * In-memory storage adapter for unit tests and non-browser environments.
 * @param {Record<string, unknown>} [initialData]
 */
export function createMemoryStorageAdapter(initialData = {}) {
  const store = new Map(Object.entries(initialData));
  return {
    async get(key) {
      return store.has(key) ? structuredClone(store.get(key)) : null;
    },
    async set(key, value) {
      store.set(key, structuredClone(value));
    },
    async remove(key) {
      store.delete(key);
    }
  };
}

/**
 * Chrome extension local storage adapter with graceful fallback.
 */
export function createChromeStorageAdapter() {
  const memoryFallback = createMemoryStorageAdapter();
  const hasChromeLocal = () =>
    typeof chrome !== 'undefined' &&
    chrome &&
    chrome.storage &&
    chrome.storage.local &&
    typeof chrome.storage.local.get === 'function';

  return {
    async get(key) {
      if (!hasChromeLocal()) {
        return memoryFallback.get(key);
      }
      return new Promise((resolve) => {
        try {
          chrome.storage.local.get(key, (data) => {
            if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.lastError) {
              resolve(null);
              return;
            }
            resolve(data && Object.prototype.hasOwnProperty.call(data, key) ? data[key] : null);
          });
        } catch {
          resolve(null);
        }
      });
    },
    async set(key, value) {
      if (!hasChromeLocal()) {
        await memoryFallback.set(key, value);
        return;
      }
      return new Promise((resolve, reject) => {
        try {
          chrome.storage.local.set({ [key]: value }, () => {
            if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.lastError) {
              reject(new Error(chrome.runtime.lastError.message));
              return;
            }
            resolve();
          });
        } catch (err) {
          reject(err);
        }
      });
    },
    async remove(key) {
      if (!hasChromeLocal()) {
        await memoryFallback.remove(key);
        return;
      }
      return new Promise((resolve) => {
        try {
          chrome.storage.local.remove(key, () => resolve());
        } catch {
          resolve();
        }
      });
    }
  };
}

/**
 * Masks a license key for safe UI display (e.g., "PSPRO-****-8F2A").
 * @param {string} key
 * @returns {string}
 */
export function maskLicenseKey(key) {
  if (typeof key !== 'string') return '';
  const trimmed = key.trim();
  if (!trimmed) return '';
  if (trimmed.length <= 8) return '****';
  const head = trimmed.slice(0, 4);
  const tail = trimmed.slice(-4);
  return `${head}-****-${tail}`;
}

function normalizeKey(raw) {
  return typeof raw === 'string' ? raw.trim() : '';
}

function extractDetailText(payload) {
  if (!payload) return '';
  if (typeof payload === 'string') return payload;
  if (typeof payload.detail === 'string') return payload.detail;
  if (Array.isArray(payload.detail)) {
    return payload.detail
      .map((item) => (typeof item === 'string' ? item : item && item.msg ? String(item.msg) : ''))
      .filter(Boolean)
      .join('; ');
  }
  if (typeof payload.error_description === 'string') return payload.error_description;
  if (typeof payload.message === 'string') return payload.message;
  if (typeof payload.error === 'string') return payload.error;
  return '';
}

function isTimestampExpired(isoString, nowMs) {
  if (!isoString) return false;
  const parsed = Date.parse(isoString);
  if (!Number.isFinite(parsed)) return false;
  return parsed <= nowMs;
}

function classifyHttpError(httpStatus, payload) {
  const detail = extractDetailText(payload);
  const lower = detail.toLowerCase();

  if (httpStatus === 404) {
    return new PolarLicenseError(
      POLAR_ERROR_CODES.INVALID_KEY,
      DEFAULT_ERROR_MESSAGES[POLAR_ERROR_CODES.INVALID_KEY],
      { httpStatus, retryable: false, details: payload }
    );
  }

  if (
    /activation/.test(lower) &&
    /(limit|exceed|maximum|max\b|reached|quota|slots?)/.test(lower)
  ) {
    return new PolarLicenseError(
      POLAR_ERROR_CODES.ACTIVATION_LIMIT_REACHED,
      DEFAULT_ERROR_MESSAGES[POLAR_ERROR_CODES.ACTIVATION_LIMIT_REACHED],
      { httpStatus, retryable: false, details: payload }
    );
  }

  if (/(revok|expir|disabl|inactive|not granted|cancel)/.test(lower)) {
    return new PolarLicenseError(
      POLAR_ERROR_CODES.EXPIRED_OR_REVOKED,
      DEFAULT_ERROR_MESSAGES[POLAR_ERROR_CODES.EXPIRED_OR_REVOKED],
      { httpStatus, retryable: false, details: payload }
    );
  }

  if (httpStatus === 403) {
    return new PolarLicenseError(
      POLAR_ERROR_CODES.EXPIRED_OR_REVOKED,
      DEFAULT_ERROR_MESSAGES[POLAR_ERROR_CODES.EXPIRED_OR_REVOKED],
      { httpStatus, retryable: false, details: payload }
    );
  }

  if (httpStatus === 400 || httpStatus === 422) {
    return new PolarLicenseError(
      POLAR_ERROR_CODES.INVALID_KEY,
      detail || DEFAULT_ERROR_MESSAGES[POLAR_ERROR_CODES.INVALID_KEY],
      { httpStatus, retryable: false, details: payload }
    );
  }

  return new PolarLicenseError(
    POLAR_ERROR_CODES.NETWORK_ERROR,
    DEFAULT_ERROR_MESSAGES[POLAR_ERROR_CODES.NETWORK_ERROR],
    { httpStatus, retryable: httpStatus >= 500 || httpStatus === 429, details: payload }
  );
}

async function parseResponseBody(response) {
  if (!response || response.status === 204) return null;
  const text = typeof response.text === 'function' ? await response.text() : '';
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
}

/**
 * Factory for a configurable, testable Polar Customer Portal license client.
 *
 * @param {{
 *   organizationId?: string,
 *   apiBaseUrl?: string,
 *   checkoutUrl?: string,
 *   storageKey?: string,
 *   offlineGraceMs?: number,
 *   defaultLabel?: string,
 *   fetchImpl?: typeof fetch,
 *   storage?: { get(k: string): Promise<any>, set(k: string, v: any): Promise<void>, remove(k: string): Promise<void> },
 *   now?: () => number
 * }} [options]
 */
export function createPolarLicenseClient(options = {}) {
  const organizationId = options.organizationId || POLAR_CONFIG.organizationId;
  const apiBaseUrl = (options.apiBaseUrl || POLAR_CONFIG.apiBaseUrl).replace(/\/+$/, '');
  const checkoutUrl = options.checkoutUrl || POLAR_CONFIG.checkoutUrl;
  const storageKey = options.storageKey || POLAR_CONFIG.storageKey;
  const offlineGraceMs =
    typeof options.offlineGraceMs === 'number' && options.offlineGraceMs >= 0
      ? options.offlineGraceMs
      : POLAR_CONFIG.offlineGraceMs;
  const defaultLabel = options.defaultLabel || POLAR_CONFIG.defaultLabel;
  const storage = options.storage || createChromeStorageAdapter();
  const now = typeof options.now === 'function' ? options.now : () => Date.now();

  const resolveFetch = () => {
    if (typeof options.fetchImpl === 'function') return options.fetchImpl;
    if (typeof globalThis.fetch === 'function') return globalThis.fetch.bind(globalThis);
    throw new PolarLicenseError(
      POLAR_ERROR_CODES.NETWORK_ERROR,
      'Fetch API is unavailable in this runtime.',
      { retryable: false }
    );
  };

  async function postPortal(endpoint, body) {
    const fetchFn = resolveFetch();
    let response;
    try {
      response = await fetchFn(`${apiBaseUrl}/${endpoint}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json'
        },
        body: JSON.stringify(body)
      });
    } catch (err) {
      throw new PolarLicenseError(
        POLAR_ERROR_CODES.NETWORK_ERROR,
        DEFAULT_ERROR_MESSAGES[POLAR_ERROR_CODES.NETWORK_ERROR],
        { retryable: true, details: err && err.message ? err.message : String(err) }
      );
    }

    const payload = await parseResponseBody(response);
    if (!response.ok) {
      throw classifyHttpError(response.status, payload);
    }
    return { status: response.status, payload };
  }

  async function getStoredLicense() {
    const stored = await storage.get(storageKey);
    if (!stored || typeof stored !== 'object' || !stored.key) return null;
    return stored;
  }

  function evaluateOfflineLicense(stored, nowMs) {
    if (!stored || !stored.key) {
      return {
        active: false,
        offlineGrace: false,
        graceRemainingMs: 0,
        reason: null,
        error: null
      };
    }

    if (stored.status !== 'granted' || isTimestampExpired(stored.expiresAt, nowMs)) {
      return {
        active: false,
        offlineGrace: false,
        graceRemainingMs: 0,
        reason: POLAR_ERROR_CODES.EXPIRED_OR_REVOKED,
        error: new PolarLicenseError(POLAR_ERROR_CODES.EXPIRED_OR_REVOKED)
      };
    }

    const lastValidated = Number(stored.lastValidatedAt);
    if (!Number.isFinite(lastValidated)) {
      return {
        active: false,
        offlineGrace: false,
        graceRemainingMs: 0,
        reason: POLAR_ERROR_CODES.OFFLINE_GRACE_EXPIRED,
        error: new PolarLicenseError(POLAR_ERROR_CODES.OFFLINE_GRACE_EXPIRED)
      };
    }

    const elapsedMs = Math.max(0, nowMs - lastValidated);
    const graceRemainingMs = Math.max(0, offlineGraceMs - elapsedMs);
    if (elapsedMs > offlineGraceMs) {
      return {
        active: false,
        offlineGrace: false,
        graceRemainingMs: 0,
        reason: POLAR_ERROR_CODES.OFFLINE_GRACE_EXPIRED,
        error: new PolarLicenseError(POLAR_ERROR_CODES.OFFLINE_GRACE_EXPIRED)
      };
    }

    return {
      active: true,
      offlineGrace: true,
      graceRemainingMs,
      reason: null,
      error: null
    };
  }

  /**
   * Activates a Polar license key on this device and persists it locally.
   * @param {string} key
   * @param {string} [label]
   */
  async function activateLicense(key, label = defaultLabel) {
    const cleanKey = normalizeKey(key);
    if (!cleanKey) {
      return {
        ok: false,
        active: false,
        offlineGrace: false,
        license: null,
        error: new PolarLicenseError(POLAR_ERROR_CODES.INVALID_KEY)
      };
    }

    try {
      const { payload } = await postPortal('activate', {
        key: cleanKey,
        organization_id: organizationId,
        label: String(label || defaultLabel).slice(0, 80)
      });

      const nowMs = now();
      const licenseObj = (payload && payload.license_key) || payload || {};
      const status = typeof licenseObj.status === 'string' ? licenseObj.status : 'granted';
      const expiresAt = licenseObj.expires_at || null;
      const activationId = (payload && payload.id) || (payload && payload.activation_id) || null;

      if (status !== 'granted' || isTimestampExpired(expiresAt, nowMs)) {
        const lockedRecord = {
          key: cleanKey,
          activationId,
          status: status === 'granted' ? 'expired' : status,
          expiresAt,
          label: String(label || defaultLabel).slice(0, 80),
          activatedAt: nowMs,
          lastValidatedAt: nowMs
        };
        await storage.set(storageKey, lockedRecord);
        return {
          ok: false,
          active: false,
          offlineGrace: false,
          license: lockedRecord,
          error: new PolarLicenseError(POLAR_ERROR_CODES.EXPIRED_OR_REVOKED)
        };
      }

      const record = {
        key: cleanKey,
        activationId,
        status: 'granted',
        expiresAt,
        label: String(label || defaultLabel).slice(0, 80),
        activatedAt: nowMs,
        lastValidatedAt: nowMs
      };
      await storage.set(storageKey, record);

      return {
        ok: true,
        active: true,
        offlineGrace: false,
        graceRemainingMs: offlineGraceMs,
        license: record,
        error: null
      };
    } catch (err) {
      const licenseErr =
        err instanceof PolarLicenseError
          ? err
          : new PolarLicenseError(POLAR_ERROR_CODES.NETWORK_ERROR, err && err.message);
      return {
        ok: false,
        active: false,
        offlineGrace: false,
        license: await getStoredLicense(),
        error: licenseErr
      };
    }
  }

  /**
   * Validates a license key (and optional activation ID) against Polar.
   * Falls back to the 7-day offline grace window if the network is unreachable.
   * @param {string} [key]
   * @param {string|null} [activationId]
   */
  async function validateLicense(key, activationId) {
    const stored = await getStoredLicense();
    const cleanKey = normalizeKey(key || (stored && stored.key) || '');
    const resolvedActivationId =
      activationId !== undefined ? activationId : (stored && stored.activationId) || null;

    if (!cleanKey) {
      return {
        ok: false,
        active: false,
        offlineGrace: false,
        license: null,
        error: new PolarLicenseError(POLAR_ERROR_CODES.INVALID_KEY)
      };
    }

    const requestBody = {
      key: cleanKey,
      organization_id: organizationId
    };
    if (resolvedActivationId) {
      requestBody.activation_id = resolvedActivationId;
    }

    try {
      const { payload } = await postPortal('validate', requestBody);
      const nowMs = now();
      const licenseObj = (payload && payload.license_key) || payload || {};
      const status = typeof licenseObj.status === 'string' ? licenseObj.status : 'granted';
      const expiresAt = licenseObj.expires_at ?? (stored ? stored.expiresAt : null);
      const nextActivationId =
        (payload && payload.activation && payload.activation.id) || resolvedActivationId;

      if (status !== 'granted' || isTimestampExpired(expiresAt, nowMs)) {
        const lockedRecord = {
          ...(stored || {}),
          key: cleanKey,
          activationId: nextActivationId,
          status: status === 'granted' ? 'expired' : status,
          expiresAt,
          lastValidatedAt: nowMs
        };
        await storage.set(storageKey, lockedRecord);
        return {
          ok: false,
          active: false,
          offlineGrace: false,
          license: lockedRecord,
          error: new PolarLicenseError(POLAR_ERROR_CODES.EXPIRED_OR_REVOKED)
        };
      }

      const updatedRecord = {
        ...(stored || {}),
        key: cleanKey,
        activationId: nextActivationId,
        status: 'granted',
        expiresAt,
        activatedAt: (stored && stored.activatedAt) || nowMs,
        lastValidatedAt: nowMs
      };
      await storage.set(storageKey, updatedRecord);

      return {
        ok: true,
        active: true,
        offlineGrace: false,
        graceRemainingMs: offlineGraceMs,
        license: updatedRecord,
        error: null
      };
    } catch (err) {
      const licenseErr =
        err instanceof PolarLicenseError
          ? err
          : new PolarLicenseError(POLAR_ERROR_CODES.NETWORK_ERROR, err && err.message);

      // Permanent revocation or invalidation immediately locks Pro locally
      if (
        licenseErr.code === POLAR_ERROR_CODES.EXPIRED_OR_REVOKED ||
        licenseErr.code === POLAR_ERROR_CODES.INVALID_KEY
      ) {
        if (stored && stored.key === cleanKey) {
          const lockedRecord = {
            ...stored,
            status:
              licenseErr.code === POLAR_ERROR_CODES.EXPIRED_OR_REVOKED ? 'revoked' : 'invalid',
            lastValidatedAt: now()
          };
          await storage.set(storageKey, lockedRecord);
          return {
            ok: false,
            active: false,
            offlineGrace: false,
            license: lockedRecord,
            error: licenseErr
          };
        }
        return {
          ok: false,
          active: false,
          offlineGrace: false,
          license: null,
          error: licenseErr
        };
      }

      // Network/transient outage: check 7-day offline grace window
      if (licenseErr.code === POLAR_ERROR_CODES.NETWORK_ERROR && stored && stored.key === cleanKey) {
        const offline = evaluateOfflineLicense(stored, now());
        if (offline.active) {
          return {
            ok: true,
            active: true,
            offlineGrace: true,
            graceRemainingMs: offline.graceRemainingMs,
            license: stored,
            error: null
          };
        }
        return {
          ok: false,
          active: false,
          offlineGrace: false,
          graceRemainingMs: 0,
          license: stored,
          error: offline.error || licenseErr
        };
      }

      return {
        ok: false,
        active: false,
        offlineGrace: false,
        license: stored,
        error: licenseErr
      };
    }
  }

  /**
   * Deactivates a license key activation on Polar and clears local state.
   * @param {string} [key]
   * @param {string|null} [activationId]
   */
  async function deactivateLicense(key, activationId) {
    const stored = await getStoredLicense();
    const cleanKey = normalizeKey(key || (stored && stored.key) || '');
    const resolvedActivationId =
      activationId !== undefined ? activationId : (stored && stored.activationId) || null;

    if (!cleanKey) {
      await storage.remove(storageKey);
      return {
        ok: true,
        active: false,
        offlineGrace: false,
        license: null,
        error: null
      };
    }

    const requestBody = {
      key: cleanKey,
      organization_id: organizationId
    };
    if (resolvedActivationId) {
      requestBody.activation_id = resolvedActivationId;
    }

    try {
      await postPortal('deactivate', requestBody);
      await storage.remove(storageKey);
      return {
        ok: true,
        active: false,
        offlineGrace: false,
        license: null,
        error: null
      };
    } catch (err) {
      const licenseErr =
        err instanceof PolarLicenseError
          ? err
          : new PolarLicenseError(POLAR_ERROR_CODES.NETWORK_ERROR, err && err.message);

      // If key is already invalid/revoked server-side, still clear local license cleanly
      if (
        licenseErr.code === POLAR_ERROR_CODES.INVALID_KEY ||
        licenseErr.code === POLAR_ERROR_CODES.EXPIRED_OR_REVOKED
      ) {
        await storage.remove(storageKey);
      }

      return {
        ok: false,
        active: false,
        offlineGrace: false,
        license: await getStoredLicense(),
        error: licenseErr
      };
    }
  }

  /**
   * Returns full local Pro license status, enforcing status, expiry, and 7-day grace window.
   */
  async function getProStatus() {
    const stored = await getStoredLicense();
    if (!stored) {
      return {
        active: false,
        offlineGrace: false,
        graceRemainingMs: 0,
        reason: null,
        maskedKey: '',
        license: null,
        checkoutUrl
      };
    }

    const evalResult = evaluateOfflineLicense(stored, now());
    return {
      active: evalResult.active,
      offlineGrace: evalResult.active ? evalResult.offlineGrace : false,
      graceRemainingMs: evalResult.graceRemainingMs,
      reason: evalResult.reason,
      error: evalResult.error,
      maskedKey: maskLicenseKey(stored.key),
      license: stored,
      checkoutUrl
    };
  }

  /**
   * Fast gate check for PageSnap Pro features.
   * Optionally triggers online re-validation when `options.revalidate` is true.
   * @param {{ revalidate?: boolean }} [gateOptions]
   * @returns {Promise<boolean>}
   */
  async function isProActive(gateOptions = {}) {
    if (gateOptions && gateOptions.revalidate) {
      const res = await validateLicense();
      return Boolean(res.active);
    }
    const status = await getProStatus();
    return Boolean(status.active);
  }

  return {
    activateLicense,
    validateLicense,
    deactivateLicense,
    getStoredLicense,
    getProStatus,
    isProActive,
    checkoutUrl
  };
}

const defaultClient = createPolarLicenseClient();

export const activateLicense = defaultClient.activateLicense;
export const validateLicense = defaultClient.validateLicense;
export const deactivateLicense = defaultClient.deactivateLicense;
export const getStoredLicense = defaultClient.getStoredLicense;
export const getProStatus = defaultClient.getProStatus;
export const isProActive = defaultClient.isProActive;
