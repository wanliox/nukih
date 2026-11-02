/**
 * Reporter stage: renders index and manifest artifacts, formats CLI output,
 * and builds immutable verification reports. All rendering delegates to the
 * canonical archive helpers so output stays consistent across entrypoints.
 */
import { LEGACY_DIR } from '../../config/defaults.js';
import {
  ERROR_CODES,
  assertArray,
  assertNonEmptyString,
  immutable,
  issue,
  successResult,
} from '../../utils/index.js';
import { renderIndex, renderManifest } from '../archive.js';

/** Render immutable index/manifest artifact texts for a set of entries. */
export function buildReports(entries, { basePath = LEGACY_DIR } = {}) {
  assertArray(entries, 'entries');
  const indexText = renderIndex(entries, { basePath });
  const manifestText = `${JSON.stringify(renderManifest(entries, { basePath }), null, 2)}\n`;
  return successResult({
    ok: true,
    indexText,
    manifestText,
    entries: immutable(entries),
    basePath,
  });
}

/** Format a deterministic CLI summary line for an inventory run. */
export function formatInventorySummary({ moved = 0, bytes = 0, dryRun = false, target = LEGACY_DIR } = {}) {
  const verb = dryRun ? 'Discovered' : 'Archived';
  return `${verb} ${moved} legacy file(s) (${bytes} bytes) -> ${target}`;
}

/** Format CLI output for a verification result. */
export function formatVerificationSummary(report) {
  if (report?.ok) {
    return `Legacy archive OK: ${report.expectedCount} files verified byte-for-byte.`;
  }
  return `Legacy archive verification FAILED\n${JSON.stringify(report, null, 2)}`;
}

/** Build an immutable verification report with an explicit `issues` array. */
export function buildVerificationReport(verification, { verifiedFiles, rootLeftovers = [] } = {}) {
  assertNonEmptyString(verifiedFiles, 'Verified files path');
  const issues = [
    ...verification.missing.map((file) => issue(ERROR_CODES.VERIFICATION_FAILED, `Missing archived file: ${file}`, { file, kind: 'missing' })),
    ...verification.unexpected.map((file) => issue(ERROR_CODES.VERIFICATION_FAILED, `Unexpected archived file: ${file}`, { file, kind: 'unexpected' })),
    ...verification.mismatched.map((m) => issue(ERROR_CODES.VERIFICATION_FAILED, `Byte mismatch for ${m.file}`, { file: m.file, kind: 'mismatched' })),
    ...verification.indexMismatch.map((file) => issue(ERROR_CODES.INVALID_INDEX, `Index row mismatch for ${file}`, { file, kind: 'indexMismatch' })),
    ...verification.extraIndexRows.map((file) => issue(ERROR_CODES.INVALID_INDEX, `Extra index row: ${file}`, { file, kind: 'extraIndexRows' })),
    ...rootLeftovers.map((file) => issue(ERROR_CODES.VERIFICATION_FAILED, `Legacy file left at root: ${file}`, { file, kind: 'rootLeftovers' })),
  ];

  return immutable({
    ok: verification.ok && rootLeftovers.length === 0 && issues.length === 0,
    expectedCount: verification.expectedCount,
    actualCount: verification.actualCount,
    missing: verification.missing,
    unexpected: verification.unexpected,
    mismatched: verification.mismatched,
    indexMismatch: verification.indexMismatch,
    extraIndexRows: verification.extraIndexRows,
    verifiedFiles,
    rootLeftovers,
    issues,
  });
}
