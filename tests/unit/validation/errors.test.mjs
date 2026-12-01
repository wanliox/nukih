import assert from 'node:assert/strict';
import test from 'node:test';
import {
  ERROR_CODES,
  ERROR_DESCRIPTIONS,
  LegacyArchiveError,
  ValidationError,
  describeErrorCode,
  failureResult,
  immutable,
  isKnownErrorCode,
  isStructuredError,
  issue,
  successResult,
} from '../../src/utils/index.js';

test('error codes and descriptions form a complete, frozen contract', () => {
  assert.ok(Object.isFrozen(ERROR_CODES));
  assert.ok(Object.isFrozen(ERROR_DESCRIPTIONS));
  for (const [key, code] of Object.entries(ERROR_CODES)) {
    assert.equal(key, code);
    assert.equal(isKnownErrorCode(code), true);
    assert.equal(describeErrorCode(code), ERROR_DESCRIPTIONS[code]);
    assert.equal(typeof ERROR_DESCRIPTIONS[code], 'string');
  }
  assert.equal(isKnownErrorCode('UNKNOWN_CODE'), false);
  assert.equal(describeErrorCode('UNKNOWN_CODE'), ERROR_DESCRIPTIONS[ERROR_CODES.LEGACY_ARCHIVE_ERROR]);
});

test('LegacyArchiveError and subclasses carry stable code, field, details and JSON output', () => {
  const cause = new Error('disk full');
  const error = new LegacyArchiveError('bad input', ERROR_CODES.INVALID_FILE, {
    cause,
    field: 'source',
    details: { name: 'a.md' },
  });
  assert.equal(error.name, 'LegacyArchiveError');
  assert.equal(error.code, ERROR_CODES.INVALID_FILE);
  assert.equal(error.cause, cause);
  assert.equal(isStructuredError(error), true);
  assert.ok(Object.isFrozen(error.details));
  assert.deepEqual(error.toJSON(), {
    name: 'LegacyArchiveError',
    code: 'INVALID_FILE',
    message: 'bad input',
    field: 'source',
    details: { name: 'a.md' },
  });

  const val = new ValidationError('oops');
  assert.equal(val.name, 'ValidationError');
  assert.equal(val.code, ERROR_CODES.INVALID_ARGUMENT);
  assert.equal(isStructuredError(val), true);
  assert.equal(isStructuredError(new Error('plain')), false);
  assert.equal(isStructuredError(Object.assign(new Error('node'), { code: 'ENOENT' })), true);
});

test('immutable, successResult, failureResult and issue deep-freeze copies', () => {
  const input = { nested: { list: [{ value: 1 }] } };
  const frozen = immutable(input);
  assert.ok(Object.isFrozen(frozen));
  assert.ok(Object.isFrozen(frozen.nested));
  assert.ok(Object.isFrozen(frozen.nested.list[0]));
  input.nested.list[0].value = 999;
  assert.equal(frozen.nested.list[0].value, 1);
  assert.throws(() => { frozen.nested.list[0].value = 2; }, TypeError);

  const ok = successResult({ count: 2, items: [1, 2] });
  assert.equal(ok.ok, true);
  assert.equal(ok.count, 2);
  assert.ok(Object.isFrozen(ok.items));

  const bad = failureResult('error text', { code: ERROR_CODES.INVALID_FILE });
  assert.equal(bad.ok, false);
  assert.equal(bad.error, 'error text');
  assert.equal(bad.code, ERROR_CODES.INVALID_FILE);

  const single = issue(ERROR_CODES.VALIDATION_FAILED, 'bad name', { file: 'x.md' });
  assert.deepEqual(single, {
    code: ERROR_CODES.VALIDATION_FAILED,
    message: 'bad name',
    file: 'x.md',
  });
  assert.ok(Object.isFrozen(single));
});
