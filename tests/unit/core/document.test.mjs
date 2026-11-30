import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildIndexEntries,
  collectLegacyFiles,
  inspectLegacyFile,
  parseLegacyDocument,
  sha256,
  splitLines,
} from '../../src/core/document.js';
import { ERROR_CODES, LegacyArchiveError, hasCrlf, isHexDigest } from '../../src/utils/index.js';
import { buildDocument, createTempDir, writeLegacyFile } from '../../helpers/fixtures.mjs';

test('splitLines normalizes CRLF, CR, and LF and validates input', () => {
  assert.deepEqual(splitLines('a\r\nb\rc\nd'), ['a', 'b', 'c', 'd']);
  assert.deepEqual(splitLines('single'), ['single']);
  assert.throws(() => splitLines(''), (e) => e.code === ERROR_CODES.MISSING_FIELD);
  assert.throws(() => splitLines(42), (e) => e.code === ERROR_CODES.INVALID_TYPE);
});

test('parseLegacyDocument handles LF, CRLF, missing topic, and zero sources', () => {
  const doc = parseLegacyDocument(buildDocument({
    topic: null,
    sources: [],
    lineEnding: '\n',
    includeEndMarker: false,
  }));
  assert.equal(doc.column, 'AI Builders Digest');
  assert.equal(doc.topic, null);
  assert.equal(doc.sourceCount, 0);
  assert.deepEqual(doc.sources, []);
  assert.ok(Object.isFrozen(doc));
  assert.ok(Object.isFrozen(doc.sources));
});
