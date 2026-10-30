/**
 * Parsing and inspection of legacy digest markdown documents.
 * Byte fidelity is preserved by inspecting raw buffers; parseLegacyDocument
 * only produces structured metadata for indexing.
 */
import { stat } from 'node:fs/promises';
import { basename, resolve } from 'node:path';
import { LEGACY_FILENAME } from '../config/defaults.js';
import {
  LegacyArchiveError,
  assertBoolean,
  assertNonEmptyString,
  immutable,
  listMarkdownFiles,
  readFileWithDigest,
  sha256,
  splitLines,
} from '../utils/index.js';

const UPDATED_LINE = /^更新时间：(.+)$/;
const COLUMN_LINE = /^栏目：(.+?)(?:　+主题：(.+))?$/;
const SOURCE_LINE = /^\|\s*来源：(\S+)\s*$/;

export function splitLines(text) {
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
  if (!Buffer.isBuffer(bufferOrString) && typeof bufferOrString !== 'string') {
    throw new LegacyArchiveError('sha256 expects a Buffer or string', 'INVALID_ARGUMENT');
  }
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
    throw new LegacyArchiveError(`${basename(resolved)}: ${error.message}`, 'INVALID_DOCUMENT', { cause: error });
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
  if (typeof strictNames !== 'boolean') {
    throw new LegacyArchiveError('strictNames must be a boolean', 'INVALID_ARGUMENT');
  }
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
