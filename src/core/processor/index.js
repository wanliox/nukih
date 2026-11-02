/**
 * Processor stage: performs the byte-preserving archive mutation using
 * descriptors validated by the validator stage. All returned results are
 * immutable and carry full integrity metadata for the reporter.
 */
import { mkdir, unlink } from 'node:fs/promises';
import { join } from 'node:path';
import {
  ERROR_CODES,
  assertArray,
  assertNonEmptyString,
  copyAndVerify,
  immutable,
  issue,
  successResult,
} from '../../utils/index.js';
