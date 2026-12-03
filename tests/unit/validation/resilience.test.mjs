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

test('withRetry succeeds after transient failures and stops immediately on permanent ones', async () => {
  let attempts = 0;
  const result = await withRetry(() => {
    attempts += 1;
    if (attempts < 3) throw Object.assign(new Error('reset'), { code: 'ECONNRESET' });
    return 'recovered';
  }, { retries: 2, retryDelayMs: 0, timeoutMs: 1000 }, 'flaky');
  assert.equal(result, 'recovered');
  assert.equal(attempts, 3);

  let permanentCalls = 0;
  await assert.rejects(
    withRetry(() => {
      permanentCalls += 1;
      throw new LegacyArchiveError('invalid', ERROR_CODES.INVALID_DOCUMENT);
    }, { retries: 3, retryDelayMs: 0 }, 'permanent'),
    (e) => e.code === ERROR_CODES.INVALID_DOCUMENT,
  );
  assert.equal(permanentCalls, 1);
});

test('withRetry reports RETRY_EXHAUSTED with sanitized attempt history', async () => {
  let calls = 0;
  await assert.rejects(
    withRetry(() => {
      calls += 1;
      throw Object.assign(new Error(`secret-value-${calls}`), { code: 'ETIMEDOUT' });
    }, { retries: 2, retryDelayMs: 0, timeoutMs: 1000 }, 'network'),
    (e) => e.code === ERROR_CODES.RETRY_EXHAUSTED
      && e.details.attempts === 3
      && e.details.failures.length === 3
      && !e.message.includes('secret-value-1'),
  );
  assert.equal(calls, 3);
});

test('withRetry wraps timeouts as retryable failures then exhausts', async () => {
  const deferred = createDeferred();
  await assert.rejects(
    withRetry(() => deferred.promise, { retries: 1, retryDelayMs: 0, timeoutMs: 8 }, 'hang'),
    (e) => e.code === ERROR_CODES.RETRY_EXHAUSTED && e.details.attempts === 2,
  );
});

test('cleanupArtifacts removes files, tolerates ENOENT, and reports other failures', async () => {
  const mock = createUnlinkMock({ failingPaths: new Map([['/tmp/keep', new Error('busy')]]) });
  const result = await cleanupArtifacts(['/tmp/a', '/tmp/missing', '/tmp/keep'], mock.fn);
  assert.equal(result.ok, false);
  assert.deepEqual(result.cleaned, ['/tmp/a', '/tmp/missing']);
  assert.equal(result.failures.length, 1);
  assert.equal(result.failures[0].path, '/tmp/keep');
  assert.deepEqual(mock.calls, ['/tmp/a', '/tmp/missing', '/tmp/keep']);

  const warnings = [];
  const clean = await cleanupArtifacts(['/tmp/missing'], createUnlinkMock({
    failingPaths: new Map([['/tmp/missing', Object.assign(new Error('gone'), { code: 'ENOENT' })]]),
  }).fn, { onWarning: (path, message) => warnings.push({ path, message }) });
  assert.equal(clean.ok, true);
  assert.deepEqual(warnings, []);
  await assert.rejects(cleanupArtifacts(['a'], null), (e) => e.code === ERROR_CODES.INVALID_TYPE);
});

test('withCleanup preserves original error on successful cleanup and reports CLEANUP_FAILED otherwise', async () => {
  const okMock = createUnlinkMock();
  await assert.rejects(
    withCleanup(() => Promise.reject(new LegacyArchiveError('original', ERROR_CODES.INVALID_FILE)), ['/tmp/partial'], okMock.fn),
    (e) => e.code === ERROR_CODES.INVALID_FILE && e.message === 'original',
  );
  assert.deepEqual(okMock.calls, ['/tmp/partial']);

  const failingMock = createUnlinkMock({ failingPaths: new Map([['/tmp/partial', 'permission denied']]) });
  await assert.rejects(
    withCleanup(() => Promise.reject(new Error('original failure')), ['/tmp/partial'], failingMock.fn),
    (e) => e.code === ERROR_CODES.CLEANUP_FAILED && e.details.cleanupFailures === 1,
  );

  const disabledMock = createUnlinkMock();
  await assert.rejects(
    withCleanup(() => Promise.reject(new Error('original')), ['/tmp/partial'], disabledMock.fn, { cleanupOnFailure: false }),
    /original/,
  );
  assert.deepEqual(disabledMock.calls, []);
});
