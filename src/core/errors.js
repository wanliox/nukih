/**
 * Backward-compatible re-export of the canonical error classes and guards.
 * Error definitions now live in src/utils/ so config and core share one source.
 */

export class LegacyArchiveError extends Error {
  constructor(message, code = 'LEGACY_ARCHIVE_ERROR', options = {}) {
    super(message, options.cause !== undefined ? { cause: options.cause } : undefined);
    this.name = 'LegacyArchiveError';
    this.code = code;
  }
}

export class ConfigError extends LegacyArchiveError {
  constructor(message, code = 'INVALID_CONFIG', options = {}) {
    super(message, code, options);
    this.name = 'ConfigError';
  }
}

export function assertNonEmptyString(value, label, ErrorType = LegacyArchiveError) {
  if (typeof value !== 'string' || value.trim() === '') {
    throw new ErrorType(`${label} must be a non-empty string`, 'INVALID_ARGUMENT');
  }
  return value;
}

export function assertArray(value, label, ErrorType = LegacyArchiveError) {
  if (!Array.isArray(value)) {
    throw new ErrorType(`${label} must be an array`, 'INVALID_ARGUMENT');
  }
  return value;
}

export function assertPlainObject(value, label, ErrorType = LegacyArchiveError) {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) {
    throw new ErrorType(`${label} must be an object`, 'INVALID_ARGUMENT');
  }
  return value;
}
