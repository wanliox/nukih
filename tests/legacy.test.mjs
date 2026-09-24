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
