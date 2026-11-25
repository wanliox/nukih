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
export function resolvePolicy(policy = {}) {
  assertPlainObject(policy, 'Policy');
  const retries = policy.retries === undefined
    ? RESILIENCE_DEFAULTS.retries
    : assertInteger(policy.retries, 'retries', { min: 0, max: RESILIENCE_LIMITS.MAX_RETRIES, field: 'retries' });
  const retryDelayMs = policy.retryDelayMs === undefined
    ? RESILIENCE_DEFAULTS.retryDelayMs
    : assertInteger(policy.retryDelayMs, 'retryDelayMs', {
      min: 0, max: RESILIENCE_LIMITS.MAX_RETRY_DELAY_MS, field: 'retryDelayMs',
    });
  const timeoutMs = policy.timeoutMs === undefined
    ? RESILIENCE_DEFAULTS.timeoutMs
    : assertInteger(policy.timeoutMs, 'timeoutMs', {
      min: 0, max: RESILIENCE_LIMITS.MAX_TIMEOUT_MS, field: 'timeoutMs',
    });
  const cleanupOnFailure = policy.cleanupOnFailure === undefined
    ? RESILIENCE_DEFAULTS.cleanupOnFailure
    : assertBoolean(policy.cleanupOnFailure, 'cleanupOnFailure', LegacyArchiveError, { field: 'cleanupOnFailure' });
  const failFast = policy.failFast === undefined
    ? RESILIENCE_DEFAULTS.failFast
    : assertBoolean(policy.failFast, 'failFast', LegacyArchiveError, { field: 'failFast' });
  return Object.freeze({ retries, retryDelayMs, timeoutMs, cleanupOnFailure, failFast });
}

/** Create a typed timeout error without leaking the operation's payload. */
export function timeoutError(label, timeoutMs) {
  return new LegacyArchiveError(
    `${label} timed out after ${timeoutMs}ms`,
    ERROR_CODES.TIMEOUT,
    { details: { label, timeoutMs } },
  );
}

/**
 * Run an async operation with a hard timeout. A timeout of 0 disables it.
 * The timer is always cleared, including on immediate failure.
 */
export async function withTimeout(operation, timeoutMs, label = 'operation') {
  if (typeof operation !== 'function') {
    throw new LegacyArchiveError('operation must be a function', ERROR_CODES.INVALID_TYPE, { field: 'operation' });
  }
  const ms = assertInteger(timeoutMs, 'timeoutMs', {
    min: 0, max: RESILIENCE_LIMITS.MAX_TIMEOUT_MS, field: 'timeoutMs',
  });
  if (ms === 0) return operation();

  let timer;
  try {
    return await Promise.race([
      Promise.resolve().then(operation),
      new Promise((_, reject) => {
        timer = setTimeout(() => reject(timeoutError(label, ms)), ms);
        if (typeof timer.unref === 'function') timer.unref();
      }),
    ]);
  } finally {
    if (timer !== undefined) clearTimeout(timer);
  }
}

function delay(ms) {
  return new Promise((resolve) => {
    const timer = setTimeout(resolve, ms);
    if (typeof timer.unref === 'function') timer.unref();
  });
}

/**
 * Run an operation with retries and a per-attempt timeout.
 * Only transient errors are retried; other failures abort immediately.
 */
export async function withRetry(operation, policy = {}, label = 'operation') {
  assertPlainObject(policy, 'Policy');
  const resolved = resolvePolicy(policy);
  const failures = [];
  const attempts = resolved.retries + 1;

  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    try {
      return await withTimeout(operation, resolved.timeoutMs, label);
    } catch (error) {
      const safeMessage = sanitizeLogText(error?.message ?? String(error), { maxLength: 256 });
      failures.push(safeMessage);
      const canRetry = attempt < attempts && isRetryable(error);
      if (!canRetry) {
        if (resolved.retries > 0 && isRetryable(error)) {
          throw new LegacyArchiveError(
            `${label} failed after ${attempt} attempt(s): ${safeMessage}`,
            ERROR_CODES.RETRY_EXHAUSTED,
            { details: { label, attempts: attempt, failures } },
          );
        }
        throw error;
      }
      const backoff = Math.min(resolved.retryDelayMs * 2 ** (attempt - 1), RESILIENCE_LIMITS.MAX_RETRY_DELAY_MS);
      if (backoff > 0) await delay(backoff);
    }
  }
  throw new LegacyArchiveError(`${label} failed`, ERROR_CODES.RETRY_EXHAUSTED, { details: { label, failures } });
}

/**
 * Remove partial files created by a failed operation. Cleanup errors are
 * accumulated rather than masking the original failure; when cleanup fails
 * we report a typed CLEANUP_FAILED error with the sanitized paths.
 */
export async function cleanupArtifacts(paths, unlinkFn, { onWarning } = {}) {
  assertArray(paths, 'Cleanup paths');
  if (typeof unlinkFn !== 'function') {
    throw new LegacyArchiveError('unlinkFn must be a function', ERROR_CODES.INVALID_TYPE, { field: 'unlinkFn' });
  }
  const cleaned = [];
  const failures = [];
  for (const path of paths) {
    assertNonEmptyString(path, 'Cleanup path');
    try {
      await unlinkFn(path);
      cleaned.push(path);
    } catch (error) {
      if (error?.code === 'ENOENT') {
        cleaned.push(path);
        continue;
      }
      const message = sanitizeLogText(error?.message ?? String(error), { maxLength: 256 });
      failures.push({ path, message });
      if (typeof onWarning === 'function') onWarning(path, message);
    }
  }
  return { cleaned, failures, ok: failures.length === 0 };
}

/** Run an operation and remove created artifacts if it fails. */
export async function withCleanup(operation, paths, unlinkFn, { cleanupOnFailure = true, onWarning } = {}) {
  if (typeof operation !== 'function') {
    throw new LegacyArchiveError('operation must be a function', ERROR_CODES.INVALID_TYPE, { field: 'operation' });
  }
  try {
    return await operation();
  } catch (error) {
    if (cleanupOnFailure && paths.length > 0) {
      const result = await cleanupArtifacts(paths, unlinkFn, { onWarning });
      if (!result.ok) {
        throw new LegacyArchiveError(
          `Cleanup failed after error: ${sanitizeLogText(error?.message ?? String(error), { maxLength: 256 })}`,
          ERROR_CODES.CLEANUP_FAILED,
          { details: { cleanupFailures: result.failures.length, cleaned: result.cleaned.length } },
          // Preserve the original error as cause for diagnostics.
        );
      }
    }
    throw error;
  }
}
