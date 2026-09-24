import assert from 'node:assert/strict';
import { copyFile, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import {
  LegacyArchiveError,
  collectLegacyFiles,
  parseIndexRows,
  parseLegacyDocument,
  parseManifest,
  renderIndex,
  renderManifest,
  sha256,
  verifyLegacyArchive,
} from '../src/legacy.js';

const SAMPLE = [
  '第六届中国（厦门）国际跨境电商展览会将凸显对接实效',
  '',
  '更新时间：09-24 2026-09-24 00:29(UTC+8)',
  '',
  '栏目：AI Builders Digest　主题：第六届中国（厦门）国际跨境电商展览会将凸显对接实效',
  '',
  '摘要',
  '中新网厦门5月27日电 (林永传)27日在厦门举行的中跨展新闻通气会通报。',
  '',
  '正文',
  '中新网厦门5月27日电 (林永传)27日在厦门举行的中跨展新闻通气会通报。',
  '',
  '展会期间将举办20余场高品质配套活动。',
  '',
  '(完)',
  '',
  '黑芝麻智能 A1000 芯片商用，大算力、低功耗。',
  '| 来源：https://github.com/example/repo/blob/main/first.md',
  '',
  '柔性电池技术突破，可穿戴设备续航能力实现翻倍提升。',
  '| 来源：https://github.com/example/repo/commit/abc123',
  '',
].join('\r\n');

async function fixture() {
  const dir = await mkdtemp(join(tmpdir(), 'nukih-legacy-'));
  return {
    dir,
    async cleanup() {
      await rm(dir, { recursive: true, force: true });
    },
  };
}

test('parseLegacyDocument extracts metadata, sections and sources from CRLF input', () => {
  const doc = parseLegacyDocument(SAMPLE);
  assert.equal(doc.title, '第六届中国（厦门）国际跨境电商展览会将凸显对接实效');
  assert.equal(doc.updatedAt, '09-24 2026-09-24 00:29(UTC+8)');
  assert.equal(doc.column, 'AI Builders Digest');
  assert.equal(doc.topic, '第六届中国（厦门）国际跨境电商展览会将凸显对接实效');
  assert.match(doc.summary, /中跨展新闻通气会通报/);
  assert.match(doc.body, /20余场高品质配套活动/);
  assert.doesNotMatch(doc.body, /\(完\)/);
  assert.equal(doc.sourceCount, 2);
  assert.deepEqual(doc.sources, [
    { headline: '黑芝麻智能 A1000 芯片商用，大算力、低功耗。', url: 'https://github.com/example/repo/blob/main/first.md' },
    { headline: '柔性电池技术突破，可穿戴设备续航能力实现翻倍提升。', url: 'https://github.com/example/repo/commit/abc123' },
  ]);
});

test('parseLegacyDocument rejects empty, untitled and malformed documents', () => {
  assert.throws(() => parseLegacyDocument(''), LegacyArchiveError);
  assert.throws(() => parseLegacyDocument('   '), LegacyArchiveError);
  assert.throws(() => parseLegacyDocument('\r\n摘要\r\n正文\r\n'), LegacyArchiveError);
  assert.throws(() => parseLegacyDocument('Title\r\n摘要\r\nOnly summary\r\n'), LegacyArchiveError);
});

test('collectLegacyFiles filters by legacy naming convention and sorts', async () => {
  const { dir, cleanup } = await fixture();
  try {
    await writeFile(join(dir, 'zzzzz-00002.md'), SAMPLE);
    await writeFile(join(dir, 'aaaaa-00001.md'), SAMPLE);
    await writeFile(join(dir, 'README.md'), '# Not legacy');
    await writeFile(join(dir, 'bad-name.md'), SAMPLE);
    assert.deepEqual(await collectLegacyFiles(dir), ['aaaaa-00001.md', 'zzzzz-00002.md']);
    assert.deepEqual(await collectLegacyFiles(dir, { strictNames: false }), ['aaaaa-00001.md', 'bad-name.md', 'README.md', 'zzzzz-00002.md']);
  } finally {
    await cleanup();
  }
});

test('renderIndex / renderManifest / parseManifest / parseIndexRows round-trip', () => {
  const entry = {
    file: 'aaaaa-00001.md',
    bytes: SAMPLE.length,
    sha256: sha256(SAMPLE),
    crlf: true,
    updatedAt: '09-24 2026-09-24 00:29(UTC+8)',
    column: 'AI Builders Digest',
    topic: 'Topic with | pipe',
    sourceCount: 2,
  };
  const index = renderIndex([entry]);
  assert.match(index, /Documents: 1/);
  assert.match(index, /Topic with \\\| pipe/);
  const rows = parseIndexRows(index);
  assert.equal(rows.size, 1);
  assert.deepEqual(rows.get(entry.file), { bytes: entry.bytes, sha256: entry.sha256 });

  const manifest = renderManifest([entry]);
  assert.equal(manifest.count, 1);
  assert.deepEqual(parseManifest(JSON.stringify(manifest)).files[0].file, entry.file);
  assert.throws(() => parseManifest('{bad json'), /Invalid manifest JSON/);
  assert.throws(() => parseManifest('{"version":99,"files":[]}'), /version 1/);
  assert.throws(() => renderIndex('not-an-array'), /entries must be an array/);
});

test('verifyLegacyArchive detects intact, missing, corrupt and extra files', async () => {
  const { dir, cleanup } = await fixture();
  try {
    const a = 'aaaaa-00001.md';
    const b = 'bbbbb-00002.md';
    await writeFile(join(dir, a), SAMPLE, 'utf8');
    await writeFile(join(dir, b), SAMPLE, 'utf8');

    const entries = [
      {
        file: a,
        bytes: Buffer.byteLength(SAMPLE),
        sha256: sha256(SAMPLE),
        crlf: true,
        updatedAt: '09-24 2026-09-24 00:29(UTC+8)',
        column: 'AI Builders Digest',
        topic: null,
        sourceCount: 2,
      },
      {
        file: b,
        bytes: Buffer.byteLength(SAMPLE),
        sha256: sha256(SAMPLE),
        crlf: true,
        updatedAt: '09-24 2026-09-24 00:29(UTC+8)',
        column: 'AI Builders Digest',
        topic: null,
        sourceCount: 2,
      },
    ];
    const indexText = renderIndex(entries);
    const manifestText = JSON.stringify(renderManifest(entries));

    let report = await verifyLegacyArchive(dir, { indexText, manifestText });
    assert.equal(report.ok, true);
    assert.equal(report.expectedCount, 2);

    await writeFile(join(dir, a), SAMPLE.replace('20余场', '30余场'), 'utf8');
    report = await verifyLegacyArchive(dir, { indexText, manifestText });
    assert.equal(report.ok, false);
    assert.equal(report.mismatched.length, 1);
    assert.equal(report.mismatched[0].file, a);

    await copyFile(join(dir, b), join(dir, 'ccccc-00003.md'));
    report = await verifyLegacyArchive(dir, { indexText, manifestText });
    assert.equal(report.ok, false);
    assert.deepEqual(report.unexpected, ['ccccc-00003.md']);
    assert.equal(report.indexMismatch.length, 0);

    await rm(join(dir, b));
    report = await verifyLegacyArchive(dir, { indexText, manifestText });
    assert.deepEqual(report.missing, [b]);

    const tamperedIndex = indexText.replace(`\`${sha256(SAMPLE)}\``, `\`${'0'.repeat(64)}\``);
    await writeFile(join(dir, b), SAMPLE, 'utf8');
    report = await verifyLegacyArchive(dir, { indexText: tamperedIndex, manifestText });
    assert.equal(report.ok, false);
    assert.ok(report.indexMismatch.length > 0);
  } finally {
    await cleanup();
  }
});

test('sha256 is deterministic for UTF-8 buffers and strings', () => {
  assert.equal(sha256(SAMPLE), sha256(Buffer.from(SAMPLE, 'utf8')));
  assert.notEqual(sha256(SAMPLE), sha256(`${SAMPLE} `));
});
