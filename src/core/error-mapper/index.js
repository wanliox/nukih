/**
 * Error-mapper stage: translates unknown exceptions and pipeline findings into
 * typed, immutable error descriptors with stable codes and safe CLI messages.
 */
import {
  ERROR_CODES,
  LegacyArchiveError,
  assertPlainObject,
  describeErrorCode,
  immutable,
  isKnownErrorCode,
} from '../../utils/index.js';

const NODE_ERROR_CODES = new Set([
  'ENOENT',
  'EACCES',
  'EPERM',
  'EISDIR',
  'ENOTDIR',
  'EEXIST',
]);

/** Map any thrown error to an immutable descriptor with a stable code. */
export function mapError(error, context = 'legacy-archive') {
  assertNonEmptyContext(context);
  const message = error instanceof Error ? error.message : String(error);
  let code = ERROR_CODES.LEGACY_ARCHIVE_ERROR;
  let cause = error instanceof Error ? error.message : undefined;
  let field;
  let details;

  if (error instanceof LegacyArchiveError) {
    code = isKnownErrorCode(error.code) ? error.code : ERROR_CODES.LEGACY_ARCHIVE_ERROR;
    field = error.field;
    details = error.details;
  } else if (typeof error?.code === 'string' && NODE_ERROR_CODES.has(error.code)) {
    code = error.code;
  }

  return immutable({
    ok: false,
    code,
    description: describeErrorCode(code),
    message,
    context,
    cliMessage: `${context}: ${message}`,
    ...(field !== undefined ? { field } : {}),
    ...(details !== undefined ? { details } : {}),
    ...(cause !== undefined ? { cause } : {}),
  });
}

function assertNonEmptyContext(context) {
  if (typeof context !== 'string' || context.trim() === '') {
    throw new LegacyArchiveError('Error context must be a non-empty string', ERROR_CODES.INVALID_ARGUMENT, {
      field: 'context',
    });
  }
}

/** Summarize a list of validation/processing findings into one typed descriptor. */
export function mapFindings(findings, context = 'legacy-archive') {
  assertNonEmptyContext(context);
  if (!Array.isArray(findings)) {
    throw new LegacyArchiveError('findings must be an array', ERROR_CODES.INVALID_TYPE, { field: 'findings' });
  }
  if (findings.length === 0) return null;
  const codes = [...new Set(findings.map((f) => (
    isKnownErrorCode(f?.code) ? f.code : ERROR_CODES.VALIDATION_FAILED
  )))].sort();
  return immutable({
    ok: false,
    code: codes[0],
    description: describeErrorCode(codes[0]),
    codes,
    message: `${findings.length} issue(s): ${findings.map((f) => f.message).join('; ')}`,
    context,
    cliMessage: `${context}: ${findings.map((f) => f.message).join('; ')}`,
    findings: immutable(findings),
  });
}

/** Convert a mapped error or finding descriptor into a CLI stderr line. */
export function formatError(mapped) {
  if (mapped === undefined || mapped === null) return 'legacy-archive: Unknown failure';
  assertPlainObject(mapped, 'Mapped error');
  return mapped.cliMessage ?? 'legacy-archive: Unknown failure';
}
