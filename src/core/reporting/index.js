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
