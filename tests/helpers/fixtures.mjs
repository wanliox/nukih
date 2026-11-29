/**
 * Shared fixtures for legacy digest documents and temporary workspace trees.
 * Every fixture is isolated in its own OS temp directory and cleaned up by the
 * caller via `cleanup()` or `using` / `await using` where supported.
 */
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { sha256 } from '../../src/utils/index.js';

export const DEFAULT_TITLE = '第六届中国（厦门）国际跨境电商展览会将凸显对接实效';
export const DEFAULT_UPDATED = '09-24 2026-09-24 00:29(UTC+8)';
export const DEFAULT_COLUMN = 'AI Builders Digest';

/** Build a well-formed legacy document with configurable sections and line endings. */
export function buildDocument({
  title = DEFAULT_TITLE,
  updatedAt = DEFAULT_UPDATED,
  column = DEFAULT_COLUMN,
  topic = DEFAULT_TITLE,
  summary = '中新网厦门5月27日电 (林永传)27日在厦门举行的中跨展新闻通气会通报。',
  body = '展会期间将举办20余场高品质配套活动，聚焦AI智能体与GEO优化。',
  sources = [
    { headline: '黑芝麻智能 A1000 芯片商用，大算力、低功耗。', url: 'https://github.com/example/repo/blob/main/first.md' },
    { headline: '柔性电池技术突破，可穿戴设备续航能力实现翻倍提升。', url: 'https://github.com/example/repo/commit/abc123' },
  ],
  lineEnding = '\r\n',
  includeEndMarker = true,
} = {}) {
  const lines = [title, ''];
  if (updatedAt !== null) lines.push(`更新时间：${updatedAt}`, '');
  if (column !== null) {
    lines.push(topic === null ? `栏目：${column}` : `栏目：${column}　主题：${topic}`, '');
  }
  lines.push('摘要', summary, '', '正文', body, '');
  if (includeEndMarker) lines.push('(完)', '');
  for (const source of sources) {
    lines.push(source.headline, `| 来源：${source.url}`, '');
  }
  return lines.join(lineEnding);
}

/** Create an isolated temporary directory with convenient file helpers. */
export async function createTempDir(prefix = 'nukih-test-') {
  const dir = await mkdtemp(join(tmpdir(), prefix));
  return {
    dir,
    path: (...parts) => join(dir, ...parts),
    async write(name, content) {
      const target = join(dir, name);
      await mkdir(join(target, '..'), { recursive: true });
      await writeFile(target, content);
      return target;
    },
    async read(name) {
      return readFile(join(dir, name), 'utf8');
    },
    async cleanup() {
      await rm(dir, { recursive: true, force: true });
    },
  };
}

/** Write a single valid legacy document named like `aaaaa-00001.md`. */
export async function writeLegacyFile(fixture, name, overrides = {}) {
  const text = typeof overrides === 'string' ? overrides : buildDocument(overrides);
  await fixture.write(name, text);
  return { name, text, bytes: Buffer.byteLength(text), sha256: sha256(text) };
}

/**
 * Build a ready-to-verify archive fixture: legacy documents in `archive/`
 * plus matching INDEX.md and manifest.json produced by the canonical renderers.
 */
export async function createArchiveFixture({ names = ['aaaaa-00001.md', 'bbbbb-00002.md'], lineEnding = '\r\n' } = {}) {
  const fixture = await createTempDir('nukih-archive-');
  const archiveDir = fixture.path('docs', 'legacy');
  await mkdir(archiveDir, { recursive: true });

  const files = [];
  for (const [index, name] of names.entries()) {
    const text = buildDocument({
      title: `Document ${index + 1} 标题`,
      lineEnding,
      sources: [{ headline: `Headline ${index + 1}`, url: `https://example.com/source/${index + 1}` }],
    });
    await fixture.write(join('docs', 'legacy', name), text);
    files.push({ name, text, bytes: Buffer.byteLength(text), sha256: sha256(text) });
  }

  const { buildIndexEntries } = await import('../../src/core/document.js');
  const { renderIndex, renderManifest } = await import('../../src/core/archive.js');
  const entries = await buildIndexEntries(archiveDir);
  const basePath = 'docs/legacy';
  await fixture.write(join('docs', 'legacy', 'INDEX.md'), renderIndex(entries, { basePath }));
  await fixture.write(join('docs', 'legacy', 'manifest.json'), `${JSON.stringify(renderManifest(entries, { basePath }), null, 2)}\n`);

  return { ...fixture, archiveDir, files, entries };
}

/** Return an entry object shaped for renderIndex / renderManifest / buildReports. */
export function makeEntryFixture(name = 'aaaaa-00001.md', overrides = {}) {
  const content = overrides.content ?? buildDocument();
  return {
    file: name,
    bytes: overrides.bytes ?? Buffer.byteLength(content),
    sha256: overrides.sha256 ?? sha256(content),
    crlf: overrides.crlf ?? content.includes('\r\n'),
    updatedAt: overrides.updatedAt ?? DEFAULT_UPDATED,
    column: overrides.column ?? DEFAULT_COLUMN,
    topic: overrides.topic ?? DEFAULT_TITLE,
    title: overrides.title ?? DEFAULT_TITLE,
    sourceCount: overrides.sourceCount ?? 2,
  };
}
