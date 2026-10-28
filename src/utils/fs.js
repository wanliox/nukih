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
