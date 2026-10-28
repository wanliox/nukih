/**
 * Small filesystem helpers shared by processor stages.
 * Raw bytes are never rewritten: archives stay byte-for-byte identical.
 */
import { copyFile, readFile, readdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { LegacyArchiveError } from './errors.js';
import { assertBoolean, assertNonEmptyString } from './guards.js';
import { hasCrlf, sha256 } from './hash.js';

/** List markdown filenames in a directory, optionally restricted to strict legacy names. */
export async function listMarkdownFiles(directory, { strictNames = true, namePattern = /\.md$/ } = {}) {
  assertNonEmptyString(directory, 'Directory path');
  assertBoolean(strictNames, 'strictNames');
  const entries = await readdir(directory, { withFileTypes: true });
  return entries
    .filter((entry) => entry.isFile() && namePattern.test(entry.name))
    .filter((entry) => !strictNames || LEGACY_NAME.test(entry.name))
    .map((entry) => entry.name)
    .sort((a, b) => a.localeCompare(b, 'en'));
}

const LEGACY_NAME = /^[a-z]{5}-\d{5}\.md$/;

/** Read a file and compute its integrity metadata in one pass. */
