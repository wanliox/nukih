import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildEntry,
  processArchive,
} from '../../src/core/processor/index.js';
import { ERROR_CODES } from '../../src/utils/index.js';
import { createTempDir, writeLegacyFile } from '../../helpers/fixtures.mjs';
import { makeDescriptor } from '../../helpers/factories.mjs';

test('buildEntry merges integrity and parsed metadata with null-safe defaults', () => {
  const descriptor = makeDescriptor();
  const entry = buildEntry(descriptor);
  assert.equal(entry.file, descriptor.file);
  assert.equal(entry.bytes, descriptor.bytes);
  assert.equal(entry.sha256, descriptor.sha256);
  assert.equal(entry.crlf, descriptor.crlf);
  assert.equal(entry.sourceCount, 2);
  assert.ok(Object.isFrozen(entry));

  const sparse = buildEntry({ file: 'aaaaa-00001.md', bytes: 10, sha256: 'a'.repeat(64), crlf: false });
  assert.equal(sparse.updatedAt, null);
  assert.equal(sparse.title, null);
  assert.equal(sparse.sourceCount, 0);
});
