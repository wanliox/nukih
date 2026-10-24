/**
 * Index/manifest rendering and byte-for-byte verification of the legacy archive.
 */
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { LEGACY_DIR } from '../config/defaults.js';
import { collectLegacyFiles, sha256, splitLines } from './document.js';
import { LegacyArchiveError, assertArray, assertNonEmptyString } from './errors.js';

function escapeCell(value) {
  const text = value === null || value === undefined ? '' : String(value);
  return text.replace(/\|/g, '\\|').replace(/\r?\n/g, ' ');
}

export function renderIndex(entries, { basePath = LEGACY_DIR } = {}) {
  assertArray(entries, 'entries');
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
  assertArray(entries, 'entries');
  assertNonEmptyString(basePath, 'Base path');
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
    throw new LegacyArchiveError(`Invalid manifest JSON: ${error.message}`, 'INVALID_MANIFEST', { cause: error });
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
