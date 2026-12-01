import assert from 'node:assert/strict';
import test from 'node:test';
import {
  formatError,
  mapError,
  mapFindings,
} from '../../src/core/error-mapper/index.js';
import {
  ERROR_CODES,
  LegacyArchiveError,
  describeErrorCode,
  issue,
} from '../../src/utils/index.js';

test('mapError wraps known typed errors with field, details, and sanitized CLI message', () => {
  const mapped = mapError(new LegacyArchiveError('bad file', ERROR_CODES.INVALID_FILE, {
    field: 'source',
    details: { name: 'a.md' },
  }), 'verify');
  assert.equal(mapped.ok, false);
  assert.equal(mapped.code, ERROR_CODES.INVALID_FILE);
  assert.equal(mapped.description, describeErrorCode(ERROR_CODES.INVALID_FILE));
  assert.equal(mapped.field, 'source');
  assert.deepEqual(mapped.details, { name: 'a.md' });
  assert.equal(mapped.cliMessage, 'verify: bad file');
  assert.ok(Object.isFrozen(mapped));
});

test('mapError handles Node fs codes, unknown codes, non-Error throws and unknown typed codes', () => {
  const nodeErr = Object.assign(new Error('missing'), { code: 'ENOENT' });
  assert.equal(mapError(nodeErr).code, 'ENOENT');
  assert.equal(mapError(Object.assign(new Error('denied'), { code: 'EACCES' })).code, 'EACCES');

  const unknownCode = mapError(Object.assign(new Error('other'), { code: 'EWEIRD' }));
  assert.equal(unknownCode.code, ERROR_CODES.LEGACY_ARCHIVE_ERROR);
  assert.equal(unknownCode.cliMessage, 'legacy-archive: other');

  assert.equal(mapError('string failure', 'ctx').message, 'string failure');
  assert.equal(mapError(null).code, ERROR_CODES.LEGACY_ARCHIVE_ERROR);

  const unknownTyped = mapError(new LegacyArchiveError('oops', 'NOT_A_CODE'));
  assert.equal(unknownTyped.code, ERROR_CODES.LEGACY_ARCHIVE_ERROR);
});

test('mapError and mapFindings validate their context and input shapes', () => {
  for (const bad of ['', '   ', undefined, 123]) {
    assert.throws(() => mapError(new Error('x'), bad), (e) => e.code === ERROR_CODES.INVALID_ARGUMENT);
    assert.throws(() => mapFindings([], bad), (e) => e.code === ERROR_CODES.INVALID_ARGUMENT);
  }
  assert.throws(() => mapFindings('not-an-array'), (e) => e.code === ERROR_CODES.INVALID_TYPE);
});

test('mapFindings summarizes empty, single, and multiple findings deterministically', () => {
  assert.equal(mapFindings([]), null);
  const one = mapFindings([issue(ERROR_CODES.INVALID_DOCUMENT, 'bad doc')], 'validate');
  assert.equal(one.code, ERROR_CODES.INVALID_DOCUMENT);
  assert.deepEqual(one.codes, [ERROR_CODES.INVALID_DOCUMENT]);
  assert.equal(one.cliMessage, 'validate: bad doc');
  assert.ok(Object.isFrozen(one.findings));

  const many = mapFindings([
    issue(ERROR_CODES.INVALID_FILE, 'missing'),
    issue('UNLISTED_CODE', 'weird'),
    issue(ERROR_CODES.INVALID_FILE, 'unreadable'),
  ]);
  assert.equal(many.code, ERROR_CODES.INVALID_FILE);
  assert.deepEqual(many.codes, [ERROR_CODES.INVALID_FILE, ERROR_CODES.VALIDATION_FAILED]);
  assert.match(many.message, /3 issue\(s\)/);
  assert.equal(many.description, describeErrorCode(ERROR_CODES.INVALID_FILE));
});

test('formatError yields CLI line for mapped descriptors and safe fallback otherwise', () => {
  const mapped = mapError(new LegacyArchiveError('broken', ERROR_CODES.INVALID_INDEX), 'verify');
  assert.equal(formatError(mapped), 'verify: broken');
  assert.equal(formatError(null), 'legacy-archive: Unknown failure');
  assert.equal(formatError({}), 'legacy-archive: Unknown failure');
  assert.throws(() => formatError('bad'), (e) => e.code === ERROR_CODES.INVALID_TYPE);
});
