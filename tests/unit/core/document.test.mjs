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

test('parseLegacyDocument rejects empty, untitled, missing-marker and empty-section documents', () => {
  const cases = [
    '',
    '   ',
    '\r\n摘要\r\n正文\r\n',
    'Title\r\n摘要\r\nOnly summary\r\n',
    'Title\r\n正文\r\nOnly body\r\n',
    'Title\r\n正文\r\nBody\r\n摘要\r\nSummary\r\n',
    'Title\r\n摘要\r\n摘要内容\r\n正文\r\n(完)\r\n',
    'Title\r\n摘要\r\n摘要内容\r\n正文\r\n(完)\r\nHeadline\r\n',
  ];
  for (const text of cases) {
    assert.throws(() => parseLegacyDocument(text), (e) => (
      e instanceof LegacyArchiveError && e.code === ERROR_CODES.INVALID_DOCUMENT
    ), `Expected INVALID_DOCUMENT for: ${JSON.stringify(text)}`);
  }
  assert.throws(() => parseLegacyDocument(123), (e) => e.code === ERROR_CODES.INVALID_TYPE);
});

test('parseLegacyDocument ignores orphan source lines and includes only paired headlines', () => {
  const text = [
    'Title',
    '摘要',
    'Summary',
    '正文',
    'Body',
    '(完)',
    '| 来源：https://example.com/orphan',
    'Paired headline',
    '| 来源：https://example.com/paired',
    'Trailing unpaired headline',
  ].join('\n');
  const doc = parseLegacyDocument(text);
  assert.equal(doc.sourceCount, 1);
  assert.deepEqual(doc.sources, [{ headline: 'Paired headline', url: 'https://example.com/paired' }]);
});

test('hash helpers compute lowercase SHA-256 and detect CRLF', () => {
  const buffer = Buffer.from('a\r\nb', 'utf8');
  assert.equal(isHexDigest(sha256(buffer)), true);
  assert.equal(sha256(buffer), sha256('a\r\nb'));
  assert.equal(hasCrlf(buffer), true);
  assert.equal(hasCrlf(Buffer.from('a\nb')), false);
  assert.throws(() => sha256(42), (e) => e.code === ERROR_CODES.INVALID_ARGUMENT);
  assert.throws(() => hasCrlf('str'), (e) => e.code === ERROR_CODES.INVALID_ARGUMENT);
});

test('collectLegacyFiles filters strict names, sorts, and handles empty directories', async () => {
  const fixture = await createTempDir();
  try {
    assert.deepEqual(await collectLegacyFiles(fixture.dir), []);
    await fixture.write('zzzzz-00002.md', buildDocument());
    await fixture.write('aaaaa-00001.md', buildDocument());
    await fixture.write('README.md', '# readme');
    await fixture.write('subdir/bbbbb-00003.md', buildDocument());
    assert.deepEqual(await collectLegacyFiles(fixture.dir), ['aaaaa-00001.md', 'zzzzz-00002.md']);
    assert.deepEqual(await collectLegacyFiles(fixture.dir, { strictNames: false }), ['README.md', 'aaaaa-00001.md', 'zzzzz-00002.md']);
    await assert.rejects(collectLegacyFiles(fixture.dir, { strictNames: 'no' }), (e) => e.code === ERROR_CODES.INVALID_TYPE);
    await assert.rejects(collectLegacyFiles(fixture.path('missing')), (e) => e.code === 'ENOENT');
  } finally {
    await fixture.cleanup();
  }
});

test('inspectLegacyFile and buildIndexEntries produce exact digest metadata', async () => {
  const fixture = await createTempDir();
  try {
    const first = await writeLegacyFile(fixture, 'aaaaa-00001.md');
    const second = await writeLegacyFile(fixture, 'bbbbb-00002.md', { lineEnding: '\n' });
    const info = await inspectLegacyFile(fixture.path(first.name));
    assert.equal(info.file, first.name);
    assert.equal(info.bytes, first.bytes);
    assert.equal(info.sha256, first.sha256);
    assert.equal(info.crlf, true);
    assert.equal(info.sourceCount, 2);
    assert.ok(Object.isFrozen(info));

    const entries = await buildIndexEntries(fixture.dir);
    assert.equal(entries.length, 2);
    assert.equal(entries[0].file, 'aaaaa-00001.md');
    assert.equal(entries[1].crlf, false);
    assert.equal(entries[1].sha256, second.sha256);
    await assert.rejects(inspectLegacyFile(fixture.path('README.md'))
      .catch(() => inspectLegacyFile(fixture.dir)), (e) => e.code === 'ENOENT' || e.code === ERROR_CODES.INVALID_FILE);
  } finally {
    await fixture.cleanup();
  }
});

test('inspectLegacyFile wraps malformed documents with filename context', async () => {
  const fixture = await createTempDir();
  try {
    await fixture.write('ccccc-00003.md', 'broken document');
    await assert.rejects(inspectLegacyFile(fixture.path('ccccc-00003.md')), (e) => (
      e instanceof LegacyArchiveError
      && e.code === ERROR_CODES.INVALID_DOCUMENT
      && e.message.includes('ccccc-00003.md')
    ));
  } finally {
    await fixture.cleanup();
  }
});
