export type PolarErrorCode =
  | 'INVALID_KEY'
  | 'EXPIRED_OR_REVOKED'
  | 'ACTIVATION_LIMIT_REACHED'
  | 'OFFLINE_GRACE_EXPIRED'
  | 'NETWORK_ERROR';

export declare const POLAR_ERROR_CODES: Readonly<Record<PolarErrorCode, PolarErrorCode>>;

export interface PolarStorageAdapter {
  get<T = unknown>(key: string): Promise<T | null>;
  set(key: string, value: unknown): Promise<void>;
  remove(key: string): Promise<void>;
}

export interface StoredPolarLicense {
  key: string;
  activationId: string | null;
  status: string;
  expiresAt: string | null;
  label?: string;
  activatedAt?: number;
  lastValidatedAt: number;
}

export interface PolarLicenseResult {
  ok: boolean;
  active: boolean;
  offlineGrace: boolean;
  graceRemainingMs?: number;
  license: StoredPolarLicense | null;
  error: PolarLicenseError | null;
}

export interface PolarProStatus {
  active: boolean;
  offlineGrace: boolean;
  graceRemainingMs: number;
  reason: PolarErrorCode | null;
  error?: PolarLicenseError | null;
  maskedKey: string;
  license: StoredPolarLicense | null;
  checkoutUrl: string;
}

export interface PolarLicenseClientOptions {
  organizationId?: string;
  apiBaseUrl?: string;
  checkoutUrl?: string;
  storageKey?: string;
  offlineGraceMs?: number;
  defaultLabel?: string;
  fetchImpl?: typeof fetch;
  storage?: PolarStorageAdapter;
  now?: () => number;
}

export declare class PolarLicenseError extends Error {
  readonly code: PolarErrorCode;
  readonly httpStatus: number | null;
  readonly retryable: boolean;
  readonly details: unknown;
  constructor(
    code: PolarErrorCode,
    message?: string,
    meta?: { httpStatus?: number | null; retryable?: boolean; details?: unknown }
  );
}

export interface PolarLicenseClient {
  activateLicense(key: string, label?: string): Promise<PolarLicenseResult>;
  validateLicense(key?: string, activationId?: string | null): Promise<PolarLicenseResult>;
  deactivateLicense(key?: string, activationId?: string | null): Promise<PolarLicenseResult>;
  getStoredLicense(): Promise<StoredPolarLicense | null>;
  getProStatus(): Promise<PolarProStatus>;
  isProActive(gateOptions?: { revalidate?: boolean }): Promise<boolean>;
  readonly checkoutUrl: string;
}

export declare function createMemoryStorageAdapter(initialData?: Record<string, unknown>): PolarStorageAdapter;
export declare function createChromeStorageAdapter(): PolarStorageAdapter;
export declare function maskLicenseKey(key: string): string;
export declare function createPolarLicenseClient(options?: PolarLicenseClientOptions): PolarLicenseClient;

export declare const activateLicense: PolarLicenseClient['activateLicense'];
export declare const validateLicense: PolarLicenseClient['validateLicense'];
export declare const deactivateLicense: PolarLicenseClient['deactivateLicense'];
export declare const getStoredLicense: PolarLicenseClient['getStoredLicense'];
export declare const getProStatus: PolarLicenseClient['getProStatus'];
export declare const isProActive: PolarLicenseClient['isProActive'];
