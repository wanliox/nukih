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
export async function readFileWithDigest(filePath) {
  assertNonEmptyString(filePath, 'File path');
  const buffer = await readFile(filePath);
  return { buffer, bytes: buffer.length, sha256: sha256(buffer), crlf: hasCrlf(buffer) };
}

/** Copy a file and confirm byte-for-byte equality with the source. */
export async function copyAndVerify(srcPath, dstPath) {
  const source = await readFileWithDigest(srcPath);
  await copyFile(srcPath, dstPath);
  const copy = await readFileWithDigest(dstPath);
  if (copy.bytes !== source.bytes || copy.sha256 !== source.sha256) {
    throw new LegacyArchiveError(`Copy verification failed for ${srcPath}`, 'COPY_MISMATCH');
  }
  return copy;
}

/** Write UTF-8 text, creating parent directories only when requested via callers. */
export async function writeUtf8(filePath, text) {
  assertNonEmptyString(filePath, 'File path');
  await writeFile(filePath, text, 'utf8');
}

export function joinPath(...parts) {
  return join(...parts);
}
