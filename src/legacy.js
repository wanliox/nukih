import { createHash } from 'node:crypto';
import { readdir, readFile, stat } from 'node:fs/promises';
import { basename, join, resolve } from 'node:path';

export const LEGACY_DIR = 'docs/legacy';
export const INDEX_FILE = 'docs/legacy/INDEX.md';
export const MANIFEST_FILE = 'docs/legacy/manifest.json';

const LEGACY_FILENAME = /^[a-z]{5}-\d{5}\.md$/;
const UPDATED_LINE = /^更新时间：(.+)$/;
const COLUMN_LINE = /^栏目：(.+?)(?:　+主题：(.+))?$/;
const SOURCE_LINE = /^\|\s*来源：(\S+)\s*$/;

export class LegacyArchiveError extends Error {
  constructor(message, code = 'LEGACY_ARCHIVE_ERROR') {
    super(message);
    this.name = 'LegacyArchiveError';
    this.code = code;
  }
}

function assertNonEmptyString(value, label) {
  if (typeof value !== 'string' || value.trim() === '') {
    throw new LegacyArchiveError(`${label} must be a non-empty string`, 'INVALID_ARGUMENT');
  }
}

function splitLines(text) {
  return text.replace(/\r\n/g, '\n').replace(/\r/g, '\n').split('\n');
}

/**
 * Parse a legacy digest document into structured fields.
 * The original text is never modified; callers that need byte fidelity should
 * use the raw buffer returned by inspectLegacyFile.
 */
export function parseLegacyDocument(text) {
  assertNonEmptyString(text, 'Document text');
  const lines = splitLines(text);
  const title = lines[0]?.trim() ?? '';
  if (!title) {
    throw new LegacyArchiveError('Document is missing a title on the first line', 'INVALID_DOCUMENT');
  }

  let updatedAt = null;
  let column = null;
  let topic = null;
  let summaryStart = -1;
  let bodyStart = -1;

  for (let i = 1; i < lines.length; i += 1) {
    const line = lines[i].trim();
    const updated = line.match(UPDATED_LINE);
    if (updated && !updatedAt) {
      updatedAt = updated[1].trim();
      continue;
    }
    const columnMatch = line.match(COLUMN_LINE);
    if (columnMatch && !column) {
      column = columnMatch[1].trim();
      topic = (columnMatch[2] ?? '').trim() || null;
      continue;
    }
    if (line === '摘要' && summaryStart === -1) summaryStart = i;
    if (line === '正文' && bodyStart === -1) {
      bodyStart = i;
      break;
    }
  }

  if (summaryStart === -1 || bodyStart === -1 || bodyStart <= summaryStart) {
    throw new LegacyArchiveError(
      `Document "${title}" is missing 摘要/正文 section markers`,
      'INVALID_DOCUMENT',
    );
  }

  const summary = lines.slice(summaryStart + 1, bodyStart).map((s) => s.trim()).filter(Boolean).join('\n');
  let bodyEnd = lines.length;
  for (let i = bodyStart + 1; i < lines.length; i += 1) {
    if (lines[i].trim() === '(完)') {
      bodyEnd = i;
      break;
    }
  }
  const body = lines.slice(bodyStart + 1, bodyEnd).map((s) => s.trim()).filter(Boolean).join('\n');
  if (!summary || !body) {
    throw new LegacyArchiveError(`Document "${title}" has an empty summary or body`, 'INVALID_DOCUMENT');
  }

  const sources = [];
  let pendingHeadline = null;
  for (let i = bodyEnd + 1; i < lines.length; i += 1) {
    const line = lines[i].trim();
    if (!line) continue;
    const sourceMatch = line.match(SOURCE_LINE);
    if (sourceMatch) {
      if (pendingHeadline) {
        sources.push({ headline: pendingHeadline, url: sourceMatch[1].trim() });
        pendingHeadline = null;
      }
      continue;
    }
    pendingHeadline = line;
  }

  return {
    title,
    updatedAt,
    column,
    topic,
    summary,
    body,
    sources,
    sourceCount: sources.length,
  };
}

export function sha256(bufferOrString) {
  return createHash('sha256').update(bufferOrString).digest('hex');
}

export async function inspectLegacyFile(filePath) {
  assertNonEmptyString(filePath, 'File path');
  const resolved = resolve(filePath);
  const buffer = await readFile(resolved);
  const info = await stat(resolved);
  if (!info.isFile()) {
    throw new LegacyArchiveError(`Not a regular file: ${resolved}`, 'INVALID_FILE');
  }
  let parsed;
  try {
    parsed = parseLegacyDocument(buffer.toString('utf8'));
  } catch (error) {
    throw new LegacyArchiveError(`${basename(resolved)}: ${error.message}`, 'INVALID_DOCUMENT');
  }
  return {
    file: basename(resolved),
    bytes: buffer.length,
    sha256: sha256(buffer),
    crlf: buffer.includes(Buffer.from('\r\n')),
    updatedAt: parsed.updatedAt,
    column: parsed.column,
    topic: parsed.topic,
    title: parsed.title,
    sourceCount: parsed.sourceCount,
  };
}

export async function collectLegacyFiles(directory, { strictNames = true } = {}) {
  assertNonEmptyString(directory, 'Directory path');
  const entries = await readdir(directory, { withFileTypes: true });
  return entries
    .filter((entry) => entry.isFile() && entry.name.endsWith('.md'))
    .filter((entry) => !strictNames || LEGACY_FILENAME.test(entry.name))
    .map((entry) => entry.name)
    .sort((a, b) => a.localeCompare(b, 'en'));
}

export async function buildIndexEntries(directory) {
  assertNonEmptyString(directory, 'Directory path');
  const names = await collectLegacyFiles(directory);
  const entries = [];
  for (const name of names) {
    entries.push(await inspectLegacyFile(join(directory, name)));
  }
  return entries;
}

function escapeCell(value) {
  const text = value === null || value === undefined ? '' : String(value);
  return text.replace(/\|/g, '\\|').replace(/\r?\n/g, ' ');
}

export function renderIndex(entries, { basePath = LEGACY_DIR } = {}) {
  if (!Array.isArray(entries)) {
    throw new LegacyArchiveError('entries must be an array', 'INVALID_ARGUMENT');
  }
  assertNonEmptyString(basePath, 'Base path');
  const totalBytes = entries.reduce((sum, e) => sum + e.bytes, 0);
  const totalSources = entries.reduce((sum, e) => sum + e.sourceCount, 0);
  const timestamps = new Set(entries.map((e) => e.updatedAt).filter(Boolean));
  const titles = new Set(entries.map((e) => e.title).filter(Boolean));
  const columns = new Set(entries.map((e) => e.column).filter(Boolean));

  const lines = [
    '# Legacy Archive Index',
    '',
    'Byte-for-byte copies of the original root-level digest markdown files.',
    'Do not edit archived files: their SHA-256 digests are recorded in `manifest.json`',
    'and verified by `npm run verify:legacy`.',
    '',
    '## Summary',
    '',
    `- Documents: ${entries.length}`,
    `- Total size: ${totalBytes} bytes`,
    `- Source entries: ${totalSources}`,
    `- Distinct titles: ${titles.size}`,
    `- Columns: ${[...columns].sort().join(', ') || '(none)'}`,
    `- Distinct update timestamps: ${timestamps.size}`,
    `- Path prefix: \`${basePath}/\``,
    '',
    '## Documents',
    '',
    '| File | Bytes | SHA-256 | Updated (UTC+8) | Column | Topic | Sources |',
    '| --- | ---: | --- | --- | --- | --- | ---: |',
  ];

  for (const e of entries) {
    lines.push(
      `| [${escapeCell(e.file)}](${e.file}) | ${e.bytes} | \`${e.sha256}\` | ${escapeCell(e.updatedAt)} | ${escapeCell(e.column)} | ${escapeCell(e.topic)} | ${e.sourceCount} |`,
    );
  }
  lines.push('');
  return `${lines.join('\n')}\n`;
}

export function renderManifest(entries, { basePath = LEGACY_DIR } = {}) {
  if (!Array.isArray(entries)) {
    throw new LegacyArchiveError('entries must be an array', 'INVALID_ARGUMENT');
  }
  return {
    version: 1,
    generatedBy: 'scripts/inventory-legacy.mjs',
    basePath,
    count: entries.length,
    totalBytes: entries.reduce((sum, e) => sum + e.bytes, 0),
    files: entries.map((e) => ({
      file: e.file,
      bytes: e.bytes,
      sha256: e.sha256,
      crlf: e.crlf,
      updatedAt: e.updatedAt,
      column: e.column,
      topic: e.topic,
      sourceCount: e.sourceCount,
    })),
  };
}

export function parseManifest(jsonText) {
  assertNonEmptyString(jsonText, 'Manifest text');
  let data;
  try {
    data = JSON.parse(jsonText);
  } catch (error) {
    throw new LegacyArchiveError(`Invalid manifest JSON: ${error.message}`, 'INVALID_MANIFEST');
  }
  if (data?.version !== 1 || !Array.isArray(data.files)) {
    throw new LegacyArchiveError('Manifest must be version 1 with a files array', 'INVALID_MANIFEST');
  }
  for (const item of data.files) {
    if (typeof item?.file !== 'string' || typeof item?.sha256 !== 'string' || !Number.isInteger(item?.bytes)) {
      throw new LegacyArchiveError('Manifest contains an invalid file entry', 'INVALID_MANIFEST');
    }
  }
  return data;
}

export function parseIndexRows(indexText) {
  assertNonEmptyString(indexText, 'Index text');
  const rows = new Map();
  const pattern = /^\| \[([^|\]]+\.md)\]\([^)]+\) \| (\d+) \| `([0-9a-f]{64})` \|/;
  for (const line of splitLines(indexText)) {
    const match = line.match(pattern);
    if (!match) continue;
    rows.set(match[1], { bytes: Number(match[2]), sha256: match[3] });
  }
  return rows;
}

/**
 * Verify that the archive matches both manifest.json and INDEX.md exactly.
 * Returns a report; throws LegacyArchiveError only for structural problems
 * such as a missing or unreadable manifest.
 */
export async function verifyLegacyArchive(directory, { indexText, manifestText } = {}) {
  assertNonEmptyString(directory, 'Directory path');
  const manifest = parseManifest(manifestText ?? await readFile(join(directory, 'manifest.json'), 'utf8'));
  const index = parseIndexRows(indexText ?? await readFile(join(directory, 'INDEX.md'), 'utf8'));
  const actual = new Set(await collectLegacyFiles(directory, { strictNames: false }));
  const expected = new Set(manifest.files.map((f) => f.file));

  const missing = [...expected].filter((f) => !actual.has(f)).sort();
  const unexpected = [...actual].filter((f) => !expected.has(f)).sort();
  const mismatched = [];
  const indexMismatch = [];

  for (const item of manifest.files) {
    if (!actual.has(item.file)) continue;
    const path = join(directory, item.file);
    const buffer = await readFile(path);
    const digest = sha256(buffer);
    if (buffer.length !== item.bytes || digest !== item.sha256) {
      mismatched.push({ file: item.file, expectedBytes: item.bytes, actualBytes: buffer.length, expectedSha256: item.sha256, actualSha256: digest });
    }
    const row = index.get(item.file);
    if (!row || row.bytes !== item.bytes || row.sha256 !== item.sha256) {
      indexMismatch.push(item.file);
    }
  }
  const extraIndexRows = [...index.keys()].filter((f) => !expected.has(f)).sort();

  return {
    ok: missing.length === 0 && unexpected.length === 0 && mismatched.length === 0 && indexMismatch.length === 0 && extraIndexRows.length === 0,
    expectedCount: expected.size,
    actualCount: actual.size,
    missing,
    unexpected,
    mismatched,
    indexMismatch,
    extraIndexRows,
  };
}
