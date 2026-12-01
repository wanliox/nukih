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

test('processArchive dry-run builds identical entries without touching files', async () => {
  const fixture = await createTempDir();
  try {
    const first = await writeLegacyFile(fixture, 'aaaaa-00001.md');
    const descriptor = makeDescriptor({ file: first.name, path: fixture.path(first.name), content: first.text });
    const result = await processArchive([descriptor], {
      legacyDir: fixture.path('docs', 'legacy'),
      dryRun: true,
    });
    assert.equal(result.ok, true);
    assert.equal(result.entries[0].sha256, first.sha256);
    assert.equal(result.dryRun, true);
    assert.equal(await fixture.read(first.name), first.text);
    await assert.rejects(fixture.read('docs/legacy/aaaaa-00001.md'), (e) => e.code === 'ENOENT');
  } finally {
    await fixture.cleanup();
  }
});

test('processArchive handles empty descriptors and reports processing failures per file', async () => {
  const fixture = await createTempDir();
  try {
    const empty = await processArchive([], { legacyDir: fixture.path('docs', 'legacy') });
    assert.equal(empty.ok, true);
    assert.deepEqual(empty.entries, []);

    const descriptor = makeDescriptor({
      file: 'aaaaa-00001.md',
      path: fixture.path('missing.md'),
      content: 'whatever',
    });
    const result = await processArchive([descriptor], { legacyDir: fixture.path('docs', 'legacy') });
    assert.equal(result.ok, false);
    assert.equal(result.entries.length, 0);
    assert.equal(result.findings.length, 1);
    assert.equal(result.findings[0].code, ERROR_CODES.PROCESSING_FAILED);
    assert.equal(result.findings[0].file, 'aaaaa-00001.md');
  } finally {
    await fixture.cleanup();
  }
});

test('processArchive validates its arguments', async () => {
  await assert.rejects(processArchive('bad', { legacyDir: '/tmp/x' }), (e) => e.code === ERROR_CODES.INVALID_TYPE);
  await assert.rejects(processArchive([]), (e) => e.code === ERROR_CODES.MISSING_FIELD);
});
