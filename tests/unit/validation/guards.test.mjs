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

test('assertArray enforces type and collection size bounds', () => {
  assert.deepEqual(assertArray([], 'items'), []);
  assert.equal(assertArray(new Array(LIMITS.MAX_COLLECTION_SIZE).fill(1), 'items').length, LIMITS.MAX_COLLECTION_SIZE);
  assert.throws(() => assertArray(undefined, 'items'), (e) => e.code === ERROR_CODES.MISSING_FIELD);
  assert.throws(() => assertArray('abc', 'items'), (e) => e.code === ERROR_CODES.INVALID_TYPE);
  assert.throws(() => assertArray([], 'items', undefined, { allowEmpty: false }), (e) => e.code === ERROR_CODES.EMPTY_COLLECTION);
  assert.throws(
    () => assertArray(new Array(LIMITS.MAX_COLLECTION_SIZE + 1), 'items'),
    (e) => e.code === ERROR_CODES.OUT_OF_RANGE,
  );
});

test('assertPlainObject, assertBoolean, assertRequiredField reject wrong shapes', () => {
  assert.deepEqual(assertPlainObject({}, 'obj'), {});
  assert.deepEqual(assertPlainObject({ a: 1 }, 'obj'), { a: 1 });
  for (const bad of [undefined, null, [], 'str', 5]) {
    assert.throws(() => assertPlainObject(bad, 'obj'), (e) => (
      bad == null ? e.code === ERROR_CODES.MISSING_FIELD : e.code === ERROR_CODES.INVALID_TYPE
    ));
  }
  assert.equal(assertBoolean(true, 'flag'), true);
  assert.equal(assertBoolean(false, 'flag'), false);
  assert.throws(() => assertBoolean('true', 'flag'), (e) => e.code === ERROR_CODES.INVALID_TYPE);
  assert.throws(() => assertBoolean(undefined, 'flag'), (e) => e.code === ERROR_CODES.MISSING_FIELD);
  assert.equal(assertRequiredField({ key: 0 }, 'key'), 0);
  assert.throws(() => assertRequiredField({}, 'key'), (e) => e.code === ERROR_CODES.MISSING_FIELD);
  assert.throws(() => assertRequiredField(null, 'key'), (e) => e.code === ERROR_CODES.MISSING_FIELD);
});

test('assertInteger enforces inclusive bounds and rejects floats / NaN', () => {
  assert.equal(assertInteger(0, 'n', { min: 0, max: 10 }), 0);
  assert.equal(assertInteger(10, 'n', { min: 0, max: 10 }), 10);
  for (const bad of [undefined, null]) {
    assert.throws(() => assertInteger(bad, 'n'), (e) => e.code === ERROR_CODES.MISSING_FIELD);
  }
  for (const bad of [1.5, NaN, Infinity, '3', true]) {
    assert.throws(() => assertInteger(bad, 'n'), (e) => e.code === ERROR_CODES.INVALID_TYPE);
  }
  assert.throws(() => assertInteger(-1, 'n', { min: 0, max: 10 }), (e) => e.code === ERROR_CODES.OUT_OF_RANGE);
  assert.throws(() => assertInteger(11, 'n', { min: 0, max: 10 }), (e) => e.code === ERROR_CODES.OUT_OF_RANGE);
});

test('assertSafePath rejects traversal, control chars, null bytes, and relative escapes', () => {
  assert.equal(assertSafePath('docs/legacy', 'path'), 'docs/legacy');
  assert.equal(assertSafePath('/tmp/archive', 'path'), '/tmp/archive');
  assert.throws(() => assertSafePath('../outside', 'path'), (e) => e.code === ERROR_CODES.UNSAFE_PATH);
  assert.throws(() => assertSafePath('a/../../b', 'path'), (e) => e.code === ERROR_CODES.UNSAFE_PATH);
  assert.throws(() => assertSafePath('..', 'path'), (e) => e.code === ERROR_CODES.UNSAFE_PATH);
  assert.throws(() => assertSafePath('.', 'path'), (e) => e.code === ERROR_CODES.UNSAFE_PATH);
  assert.throws(() => assertSafePath('a\u0000b', 'path'), (e) => e.code === ERROR_CODES.UNSAFE_PATH);
  assert.throws(() => assertSafePath('a\nb', 'path'), (e) => e.code === ERROR_CODES.UNSAFE_PATH);
  assert.throws(() => assertSafePath('/abs/path', 'path', { allowAbsolute: false }), (e) => e.code === ERROR_CODES.UNSAFE_PATH);
  assert.throws(() => assertSafePath('x'.repeat(LIMITS.MAX_PATH_LENGTH + 1), 'path'), (e) => e.code === ERROR_CODES.OUT_OF_RANGE);
});

test('assertSafeIdentifier, assertSha256, and assertHttpUrl enforce their formats', () => {
  assert.equal(assertSafeIdentifier('aaaaa-00001.md'), 'aaaaa-00001.md');
  assert.throws(() => assertSafeIdentifier('../evil.md'), (e) => e.code === ERROR_CODES.UNSAFE_IDENTIFIER);
  assert.throws(() => assertSafeIdentifier('_leading.md'), (e) => e.code === ERROR_CODES.UNSAFE_IDENTIFIER);
  assert.equal(assertSha256(VALID_DIGEST), VALID_DIGEST);
  assert.throws(() => assertSha256(VALID_DIGEST.toUpperCase()), (e) => e.code === ERROR_CODES.INVALID_DIGEST);
  assert.throws(() => assertSha256('deadbeef'), (e) => e.code === ERROR_CODES.INVALID_DIGEST);
  assert.equal(assertHttpUrl('https://example.com/a?x=1'), 'https://example.com/a?x=1');
  assert.equal(assertHttpUrl('http://example.com'), 'http://example.com');
  for (const bad of ['ftp://example.com', 'https://user:pass@example.com', 'not-a-url', 'https://exa mple.com']) {
    assert.throws(() => assertHttpUrl(bad, 'url'), (e) => e.code === ERROR_CODES.INVALID_URL);
  }
});
