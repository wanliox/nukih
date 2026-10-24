/**
 * Parsing and hashing of legacy digest markdown documents.
 * Byte fidelity is preserved by inspecting raw buffers; parseLegacyDocument
 * only produces structured metadata for indexing.
 */
import { createHash } from 'node:crypto';
import { readdir, readFile, stat } from 'node:fs/promises';
import { basename, join, resolve } from 'node:path';
import { LEGACY_FILENAME } from '../config/defaults.js';
import { LegacyArchiveError, assertNonEmptyString, assertPlainObject } from './errors.js';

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
