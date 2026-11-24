/**
 * Retry, timeout, and cleanup policies shared by core and service modules.
 * Operations are bounded in time and attempts; transient failures are retried
 * with capped exponential backoff, and partial artifacts are cleaned up on
 * failure. Every error is reported with a stable code and sanitized message.
 */
import { RESILIENCE_DEFAULTS, RESILIENCE_LIMITS } from '../config/defaults.js';
import {
  ERROR_CODES,
  LegacyArchiveError,
  assertArray,
  assertBoolean,
  assertInteger,
  assertNonEmptyString,
  assertPlainObject,
  sanitizeLogText,
} from './index.js';

const TRANSIENT_CODES = new Set([
  'ETIMEDOUT', 'ECONNRESET', 'ECONNREFUSED', 'EPIPE', 'EAGAIN', 'EBUSY', 'EMFILE',
  ERROR_CODES.TIMEOUT,
]);

/** True for transient errors eligible for retry. */
export function isRetryable(error) {
  if (error instanceof LegacyArchiveError && error.code === ERROR_CODES.RETRY_EXHAUSTED) return false;
  return typeof error?.code === 'string' && TRANSIENT_CODES.has(error.code);
}

/** Normalize and validate a policy object, applying defaults for missing keys. */
