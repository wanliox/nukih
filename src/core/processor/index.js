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

/** Merge copy integrity metadata with parsed document metadata. */
export function buildEntry(descriptor) {
  const { file, bytes, sha256, crlf, metadata } = descriptor;
  return immutable({
    file,
    bytes,
    sha256,
    crlf,
    updatedAt: metadata?.updatedAt ?? null,
    column: metadata?.column ?? null,
    topic: metadata?.topic ?? null,
    title: metadata?.title ?? null,
    sourceCount: metadata?.sourceCount ?? 0,
  });
}
