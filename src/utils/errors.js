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
  TIMEOUT: 'TIMEOUT',
  RETRY_EXHAUSTED: 'RETRY_EXHAUSTED',
  CLEANUP_FAILED: 'CLEANUP_FAILED',
  LEGACY_ARCHIVE_ERROR: 'LEGACY_ARCHIVE_ERROR',
  // Filesystem error codes surfaced by the mapper
  ENOENT: 'ENOENT',
  EACCES: 'EACCES',
  EPERM: 'EPERM',
  EISDIR: 'EISDIR',
  ENOTDIR: 'ENOTDIR',
  EEXIST: 'EEXIST',
  ETIMEDOUT: 'ETIMEDOUT',
  ECONNRESET: 'ECONNRESET',
});

export const ERROR_DESCRIPTIONS = Object.freeze({
  [ERROR_CODES.MISSING_FIELD]: 'A required field is absent or null',
  [ERROR_CODES.INVALID_TYPE]: 'A value has the wrong JavaScript type',
  [ERROR_CODES.EMPTY_COLLECTION]: 'A collection must contain at least one item',
  [ERROR_CODES.COLLECTION_TOO_LARGE]: 'A collection exceeds the configured maximum size',
  [ERROR_CODES.OUT_OF_RANGE]: 'A numeric or length value is outside its allowed range',
  [ERROR_CODES.UNSAFE_PATH]: 'A path contains unsafe characters or traversal segments',
  [ERROR_CODES.UNSAFE_IDENTIFIER]: 'An identifier contains disallowed characters',
  [ERROR_CODES.INVALID_URL]: 'A source URL is not a valid http(s) URL',
  [ERROR_CODES.INVALID_DIGEST]: 'A value is not a lowercase 64-character SHA-256 hex digest',
  [ERROR_CODES.INVALID_ARGUMENT]: 'An argument failed a legacy boundary check',
  [ERROR_CODES.INVALID_CONFIG]: 'The resolved configuration is invalid',
  [ERROR_CODES.CONFIG_PATH_ESCAPE]: 'A configured path escapes the workspace root',
  [ERROR_CODES.INVALID_DOCUMENT]: 'A legacy digest document is malformed',
  [ERROR_CODES.INVALID_FILE]: 'A referenced file is missing, unreadable, or too large',
  [ERROR_CODES.INVALID_MANIFEST]: 'The manifest is malformed or inconsistent',
  [ERROR_CODES.INVALID_INDEX]: 'The index is malformed or inconsistent',
  [ERROR_CODES.COPY_MISMATCH]: 'A copied file did not match its source byte-for-byte',
  [ERROR_CODES.VALIDATION_FAILED]: 'One or more validation findings were reported',
  [ERROR_CODES.PROCESSING_FAILED]: 'An archive processing stage failed',
  [ERROR_CODES.REPORTING_FAILED]: 'A reporting stage failed',
  [ERROR_CODES.VERIFICATION_FAILED]: 'Archive verification found discrepancies',
  [ERROR_CODES.TIMEOUT]: 'An operation exceeded its configured timeout',
  [ERROR_CODES.RETRY_EXHAUSTED]: 'All configured retry attempts failed',
  [ERROR_CODES.CLEANUP_FAILED]: 'Failed to clean up a partial artifact after a failure',
  [ERROR_CODES.ETIMEDOUT]: 'An operation timed out',
  [ERROR_CODES.ECONNRESET]: 'A connection was reset by the peer',
  [ERROR_CODES.LEGACY_ARCHIVE_ERROR]: 'An unspecified legacy archive error occurred',
});

/** Look up the human-readable description of a structured error code. */
export function describeErrorCode(code) {
  return ERROR_DESCRIPTIONS[code] ?? ERROR_DESCRIPTIONS[ERROR_CODES.LEGACY_ARCHIVE_ERROR];
}

/** True when the code is part of the published error contract. */
export function isKnownErrorCode(code) {
  return typeof code === 'string' && Object.hasOwn(ERROR_DESCRIPTIONS, code);
}

export class LegacyArchiveError extends Error {
  constructor(message, code = ERROR_CODES.LEGACY_ARCHIVE_ERROR, options = {}) {
    super(message, options.cause !== undefined ? { cause: options.cause } : undefined);
    this.name = 'LegacyArchiveError';
    this.code = code;
    if (options.field !== undefined) this.field = options.field;
    if (options.details !== undefined) {
      this.details = Object.freeze({ ...options.details });
    }
  }

  /** Structured, JSON-serializable representation for API and CLI consumers. */
  toJSON() {
    return {
      name: this.name,
      code: this.code,
      message: this.message,
      ...(this.field !== undefined ? { field: this.field } : {}),
      ...(this.details !== undefined ? { details: this.details } : {}),
    };
  }
}

export class ConfigError extends LegacyArchiveError {
  constructor(message, code = ERROR_CODES.INVALID_CONFIG, options = {}) {
    super(message, code, options);
    this.name = 'ConfigError';
  }
}

/** Typed error for public API boundary validation failures. */
export class ValidationError extends LegacyArchiveError {
  constructor(message, code = ERROR_CODES.INVALID_ARGUMENT, options = {}) {
    super(message, code, options);
    this.name = 'ValidationError';
  }
}

/** True for any error that follows the structured error contract. */
export function isStructuredError(error) {
  return error instanceof LegacyArchiveError
    || (error instanceof Error && isKnownErrorCode(error.code));
}
