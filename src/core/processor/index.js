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

/**
 * Archive validated descriptors into legacyDir, verifying each copy before
 * removing its source. Dry-run builds identical metadata without any writes.
 */
export async function processArchive(descriptors, { legacyDir, dryRun = false } = {}) {
  assertArray(descriptors, 'descriptors');
  assertNonEmptyString(legacyDir, 'Legacy directory');

  if (!dryRun && descriptors.length > 0) {
    await mkdir(legacyDir, { recursive: true });
  }

  const entries = [];
  const findings = [];
  for (const descriptor of descriptors) {
    const entry = buildEntry(descriptor);
    if (!dryRun) {
      const dstPath = join(legacyDir, descriptor.file);
      try {
        const copied = await copyAndVerify(descriptor.path, dstPath);
        if (copied.bytes !== descriptor.bytes || copied.sha256 !== descriptor.sha256) {
          findings.push(issue(ERROR_CODES.COPY_MISMATCH, `Copy mismatch for ${descriptor.file}`, { file: descriptor.file }));
          continue;
        }
        await unlink(descriptor.path);
      } catch (error) {
        findings.push(issue(ERROR_CODES.PROCESSING_FAILED, `Failed to archive ${descriptor.file}: ${error.message}`, {
          file: descriptor.file,
          code: error.code ?? ERROR_CODES.PROCESSING_FAILED,
        }));
        continue;
      }
    }
    entries.push(entry);
  }

  return successResult({
    ok: findings.length === 0 && entries.length === descriptors.length,
    entries,
    findings,
    bytes: entries.reduce((sum, e) => sum + e.bytes, 0),
    dryRun,
    target: legacyDir,
  });
}
