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

