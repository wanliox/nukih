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

test('renderManifest and parseManifest round-trip, reject malformed JSON and schema', () => {
  const entry = makeEntryFixture();
  const manifest = renderManifest([entry], { basePath: 'docs/legacy' });
  assert.equal(manifest.version, 1);
  assert.equal(manifest.count, 1);
  assert.equal(manifest.totalBytes, entry.bytes);
  assert.equal(manifest.files[0].sha256, entry.sha256);

  const parsed = parseManifest(`${JSON.stringify(manifest, null, 2)}\n`);
  assert.deepEqual(parsed, manifest);

  assert.throws(() => parseManifest(''), (e) => e.code === ERROR_CODES.MISSING_FIELD);
  assert.throws(() => parseManifest('{bad'), (e) => e.code === ERROR_CODES.INVALID_MANIFEST);
  assert.throws(() => parseManifest('{"version":2,"files":[]}'), (e) => e.code === ERROR_CODES.INVALID_MANIFEST);
  assert.throws(() => parseManifest('{"version":1}'), (e) => e.code === ERROR_CODES.INVALID_MANIFEST);
  assert.throws(() => parseManifest('{"version":1,"files":[{"file":"a.md"}]}'), (e) => e.code === ERROR_CODES.INVALID_MANIFEST);
  assert.throws(() => renderManifest('bad'), (e) => e.code === ERROR_CODES.INVALID_TYPE);
});

test('parseIndexRows extracts valid rows and ignores headers or malformed lines', () => {
  const entry = makeEntryFixture();
  const text = renderIndex([entry]);
  const rows = parseIndexRows(text);
  assert.equal(rows.size, 1);
  assert.deepEqual(rows.get(entry.file), { bytes: entry.bytes, sha256: entry.sha256 });
  assert.equal(parseIndexRows('# Header\n| File | Bytes |\n').size, 0);
  assert.throws(() => parseIndexRows(''), (e) => e.code === ERROR_CODES.MISSING_FIELD);
});

test('verifyLegacyArchive accepts an intact archive and detects all discrepancy classes', async () => {
  const fixture = await createArchiveFixture();
  try {
    const indexPath = fixture.path('docs', 'legacy', 'INDEX.md');
    const manifestPath = fixture.path('docs', 'legacy', 'manifest.json');
    const indexText = await fixture.read('docs/legacy/INDEX.md');
    const manifestText = await fixture.read('docs/legacy/manifest.json');

    let report = await verifyLegacyArchive(fixture.archiveDir);
    assert.equal(report.ok, true);
    assert.equal(report.expectedCount, 2);
    assert.deepEqual(report.missing, []);
    assert.deepEqual(report.extraIndexRows, []);

    // Corrupt bytes of one file while leaving metadata intact.
    const [first] = fixture.files;
    await fixture.write(`docs/legacy/${first.name}`, first.text.replace('20余场', '30余场'));
    report = await verifyLegacyArchive(fixture.archiveDir, { indexText, manifestText });
    assert.equal(report.ok, false);
    assert.equal(report.mismatched.length, 1);
    assert.equal(report.mismatched[0].file, first.name);
    assert.equal(report.mismatched[0].actualSha256, sha256(first.text.replace('20余场', '30余场')));

    // Restore and add an unexpected file.
    await fixture.write(`docs/legacy/${first.name}`, first.text);
    await fixture.write('docs/legacy/ccccc-00003.md', first.text);
    report = await verifyLegacyArchive(fixture.archiveDir, { indexText, manifestText });
    assert.deepEqual(report.unexpected, ['ccccc-00003.md']);

    // Remove a manifest file.
    await fixture.write(`docs/legacy/${first.name}`, first.text);
    const { rm } = await import('node:fs/promises');
    await rm(fixture.path('docs', 'legacy', fixture.files[1].name));
    report = await verifyLegacyArchive(fixture.archiveDir, { indexText, manifestText });
    assert.deepEqual(report.missing, [fixture.files[1].name]);

    // Tampered index row yields indexMismatch and extraIndexRows.
    const altered = indexText.replace(`\`${fixture.files[1].sha256}\``, `\`${'0'.repeat(64)}\``);
    await fixture.write(`docs/legacy/${fixture.files[1].name}`, fixture.files[1].text);
    report = await verifyLegacyArchive(fixture.archiveDir, { indexText: altered, manifestText });
    assert.deepEqual(report.indexMismatch, [fixture.files[1].name]);

    const extraRow = renderIndex([...fixture.entries, makeEntryFixture('ddddd-00004.md')]);
    report = await verifyLegacyArchive(fixture.archiveDir, { indexText: extraRow, manifestText });
    assert.deepEqual(report.extraIndexRows, ['ddddd-00004.md']);
    assert.ok(indexPath && manifestPath);
  } finally {
    await fixture.cleanup();
  }
});

test('verifyLegacyArchive throws typed errors for bad directory or missing manifest', async () => {
  const fixture = await createTempDir();
  try {
    await assert.rejects(verifyLegacyArchive(''), (e) => e.code === ERROR_CODES.MISSING_FIELD);
    await assert.rejects(verifyLegacyArchive(fixture.path('absent')), (e) => e.code === 'ENOENT');
    await assert.rejects(verifyLegacyArchive(fixture.dir, { manifestText: '{bad' }), (e) => (
      e instanceof LegacyArchiveError && e.code === ERROR_CODES.INVALID_MANIFEST
    ));
  } finally {
    await fixture.cleanup();
  }
});
