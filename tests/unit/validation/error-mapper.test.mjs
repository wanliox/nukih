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
