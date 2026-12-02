import assert from 'node:assert/strict';
import test from 'node:test';
import {
  cleanupArtifacts,
  isRetryable,
  resolvePolicy,
  timeoutError,
  withCleanup,
  withRetry,
  withTimeout,
} from '../../src/utils/resilience.js';
import { ERROR_CODES, LegacyArchiveError } from '../../src/utils/index.js';
import { createDeferred, createUnlinkMock } from '../../mocks/sinks.mjs';

test('isRetryable distinguishes transient node errors from permanent and exhausted ones', () => {
  assert.equal(isRetryable(Object.assign(new Error('reset'), { code: 'ECONNRESET' })), true);
  assert.equal(isRetryable(Object.assign(new Error('slow'), { code: 'ETIMEDOUT' })), true);
  assert.equal(isRetryable(timeoutError('op', 10)), true);
  assert.equal(isRetryable(new LegacyArchiveError('exhausted', ERROR_CODES.RETRY_EXHAUSTED)), false);
  assert.equal(isRetryable(new LegacyArchiveError('bad', ERROR_CODES.INVALID_FILE)), false);
  assert.equal(isRetryable(new Error('plain')), false);
});

test('resolvePolicy applies defaults and validates boundary values', () => {
  assert.deepEqual(resolvePolicy(), {
    retries: 2, retryDelayMs: 25, timeoutMs: 15_000, cleanupOnFailure: true, failFast: false,
  });
  assert.equal(Object.isFrozen(resolvePolicy()), true);
  assert.equal(resolvePolicy({ retries: 0, timeoutMs: 0 }).retries, 0);
  assert.throws(() => resolvePolicy(null), (e) => e.code === ERROR_CODES.INVALID_TYPE);
  assert.throws(() => resolvePolicy({ retries: 6 }), (e) => e.code === ERROR_CODES.OUT_OF_RANGE);
  assert.throws(() => resolvePolicy({ cleanupOnFailure: 'yes' }), (e) => e.code === ERROR_CODES.INVALID_TYPE);
});

test('withTimeout resolves fast operations, supports disabled timeout, and rejects slow ones', async () => {
  assert.equal(await withTimeout(async () => 42, 1000, 'fast'), 42);
  assert.equal(await withTimeout(async () => 'ok', 0, 'disabled'), 'ok');
  await assert.rejects(
    withTimeout(() => new Promise(() => {}), 10, 'slow-op'),
    (e) => e instanceof LegacyArchiveError
      && e.code === ERROR_CODES.TIMEOUT
      && e.details.label === 'slow-op'
      && e.details.timeoutMs === 10,
  );
  await assert.rejects(withTimeout('not-a-fn', 10), (e) => e.code === ERROR_CODES.INVALID_TYPE);
  await assert.rejects(withTimeout(() => {}, -1), (e) => e.code === ERROR_CODES.OUT_OF_RANGE);
});
