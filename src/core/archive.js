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

