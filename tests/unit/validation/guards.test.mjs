import assert from 'node:assert/strict';
import test from 'node:test';
import {
  ERROR_CODES,
  LIMITS,
  ValidationError,
  assertArray,
  assertBoolean,
  assertHttpUrl,
  assertInteger,
  assertNonEmptyString,
  assertPlainObject,
  assertRequiredField,
  assertSafeIdentifier,
  assertSafePath,
  assertSha256,
} from '../../src/utils/index.js';

const VALID_DIGEST = 'a'.repeat(64);

test('assertNonEmptyString covers normal, boundary, empty and malformed input', () => {
  assert.equal(assertNonEmptyString('hello', 'value'), 'hello');
  assert.equal(assertNonEmptyString('x'.repeat(LIMITS.MAX_STRING_LENGTH), 'value').length, LIMITS.MAX_STRING_LENGTH);
  assert.throws(
    () => assertNonEmptyString('x'.repeat(LIMITS.MAX_STRING_LENGTH + 1), 'value'),
    (error) => error instanceof ValidationError === false
      && error.code === ERROR_CODES.OUT_OF_RANGE && error.details.actualLength === LIMITS.MAX_STRING_LENGTH + 1,
  );
  for (const bad of [undefined, null]) {
    assert.throws(() => assertNonEmptyString(bad, 'value'), (e) => e.code === ERROR_CODES.MISSING_FIELD);
  }
  for (const bad of ['', '   \t\n', 42, {}, []]) {
    assert.throws(() => assertNonEmptyString(bad, 'value', ValidationError, { field: 'value' }), (e) => (
      e instanceof ValidationError
      && (e.code === ERROR_CODES.MISSING_FIELD || e.code === ERROR_CODES.INVALID_TYPE)
      && e.field === 'value'
    ));
  }
  assert.throws(() => assertNonEmptyString('line\nbreak', 'value'), (e) => e.code === ERROR_CODES.UNSAFE_IDENTIFIER);
  assert.equal(assertNonEmptyString('line\nbreak', 'value', undefined, { allowControlCharacters: true }), 'line\nbreak');
});
