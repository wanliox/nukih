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

test('processArchive archives validated files byte-for-byte and removes originals', async () => {
  const fixture = await createTempDir();
  try {
    const first = await writeLegacyFile(fixture, 'aaaaa-00001.md');
    const second = await writeLegacyFile(fixture, 'bbbbb-00002.md', { lineEnding: '\n' });
    const descriptors = [
      makeDescriptor({ file: first.name, path: fixture.path(first.name), content: first.text }),
      makeDescriptor({ file: second.name, path: fixture.path(second.name), content: second.text }),
    ];
    const result = await processArchive(descriptors, { legacyDir: fixture.path('docs', 'legacy') });
    assert.equal(result.ok, true);
    assert.equal(result.entries.length, 2);
    assert.equal(result.bytes, first.bytes + second.bytes);
    assert.equal(result.dryRun, false);
    assert.equal(await fixture.read(`docs/legacy/${first.name}`), first.text);
    await assert.rejects(fixture.read(first.name), (e) => e.code === 'ENOENT');
    assert.ok(Object.isFrozen(result.entries));
  } finally {
    await fixture.cleanup();
  }
});
