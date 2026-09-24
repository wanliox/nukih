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
