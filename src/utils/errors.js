/**
 * Canonical error types shared by configuration, core pipeline, and entrypoints.
 * Kept in utils so guard helpers and core modules can depend on them without
 * introducing circular imports through core/errors.js.
 */

export const ERROR_CODES = Object.freeze({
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
