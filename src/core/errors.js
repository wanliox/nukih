/**
 * Shared error types and argument guards for the archive core layer.
 * Core must not import from configuration, entrypoints, or interfaces.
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

