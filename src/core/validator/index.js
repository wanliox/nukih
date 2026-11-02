/**
 * Validator stage: checks structural and boundary invariants before any file
 * is copied, moved, or written. Every finding is returned as a stable,
 * immutable issue rather than throwing mid-way through a mutation.
 */
import { stat } from 'node:fs/promises';
import { basename, join, resolve } from 'node:path';
import {
  ERROR_CODES,
  assertArray,
  assertBoolean,
  assertNonEmptyString,
  assertPlainObject,
  immutable,
  issue,
  readFileWithDigest,
  successResult,
} from '../../utils/index.js';
import { parseLegacyDocument } from '../document.js';

/** Validate an already-loaded config object without repeating loader logic. */
