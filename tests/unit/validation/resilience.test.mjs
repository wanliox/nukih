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
