import assert from 'node:assert/strict';
import test from 'node:test';
import {
  parseIndexRows,
  parseManifest,
  renderIndex,
  renderManifest,
  verifyLegacyArchive,
} from '../../src/core/archive.js';
import { ERROR_CODES, LegacyArchiveError, sha256 } from '../../src/utils/index.js';
import { createArchiveFixture, makeEntryFixture } from '../../helpers/fixtures.mjs';

test('renderIndex renders summary, pipes, empty collection and custom basePath', () => {
  const empty = renderIndex([], { basePath: 'archive' });
  assert.match(empty, /Documents: 0/);
  assert.match(empty, /Columns: \(none\)/);
  assert.match(empty, /Path prefix: `archive\/`/);

  const entry = makeEntryFixture('aaaaa-00001.md', { topic: 'Topic | with pipe', title: 'Title | A' });
  const text = renderIndex([entry]);
  assert.match(text, /Documents: 1/);
  assert.match(text, /Topic with \\\| pipe/);
  assert.match(text, /Total size: \d+ bytes/);
  assert.throws(() => renderIndex(null), (e) => e.code === ERROR_CODES.INVALID_TYPE);
  assert.throws(() => renderIndex([], { basePath: '' }), (e) => e.code === ERROR_CODES.MISSING_FIELD);
});
