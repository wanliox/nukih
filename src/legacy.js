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

