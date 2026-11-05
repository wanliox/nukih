/**
 * Canonical error types and structured error codes shared by configuration,
 * core pipeline, and entrypoints. Kept in utils so guard helpers and core
 * modules can depend on them without circular imports through core/errors.js.
 *
 * Error contract:
 * - Every validation failure carries a stable `code` from ERROR_CODES.
 * - Structured failures may also carry `field` and `details` (serialized via
 *   `toJSON()`), enabling callers to report machine-readable diagnostics.
 * - Existing codes are preserved for backward compatibility.
 */

export const ERROR_CODES = Object.freeze({
  // Input boundary codes
  MISSING_FIELD: 'MISSING_FIELD',
  INVALID_TYPE: 'INVALID_TYPE',
  EMPTY_COLLECTION: 'EMPTY_COLLECTION',
  COLLECTION_TOO_LARGE: 'COLLECTION_TOO_LARGE',
  OUT_OF_RANGE: 'OUT_OF_RANGE',
  UNSAFE_PATH: 'UNSAFE_PATH',
  UNSAFE_IDENTIFIER: 'UNSAFE_IDENTIFIER',
  INVALID_URL: 'INVALID_URL',
  INVALID_DIGEST: 'INVALID_DIGEST',
  // Generic / legacy compatibility codes
  INVALID_ARGUMENT: 'INVALID_ARGUMENT',
  INVALID_CONFIG: 'INVALID_CONFIG',
  CONFIG_PATH_ESCAPE: 'CONFIG_PATH_ESCAPE',
  INVALID_DOCUMENT: 'INVALID_DOCUMENT',
  INVALID_FILE: 'INVALID_FILE',
  INVALID_MANIFEST: 'INVALID_MANIFEST',
  INVALID_INDEX: 'INVALID_INDEX',
  COPY_MISMATCH: 'COPY_MISMATCH',
  VALIDATION_FAILED: 'VALIDATION_FAILED',
  PROCESSING_FAILED: 'PROCESSING_FAILED',
  REPORTING_FAILED: 'REPORTING_FAILED',
  VERIFICATION_FAILED: 'VERIFICATION_FAILED',
  LEGACY_ARCHIVE_ERROR: 'LEGACY_ARCHIVE_ERROR',
  // Filesystem error codes surfaced by the mapper
  ENOENT: 'ENOENT',
  EACCES: 'EACCES',
  EPERM: 'EPERM',
  EISDIR: 'EISDIR',
  ENOTDIR: 'ENOTDIR',
  EEXIST: 'EEXIST',
});

export class LegacyArchiveError extends Error {
  constructor(message, code = ERROR_CODES.LEGACY_ARCHIVE_ERROR, options = {}) {
    super(message, options.cause !== undefined ? { cause: options.cause } : undefined);
    this.name = 'LegacyArchiveError';
    this.code = code;
  }
}

export class ConfigError extends LegacyArchiveError {
  constructor(message, code = ERROR_CODES.INVALID_CONFIG, options = {}) {
    super(message, code, options);
    this.name = 'ConfigError';
  }
}
