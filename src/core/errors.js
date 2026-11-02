/**
 * Backward-compatible re-export of the canonical error classes and guards.
 * Error definitions now live in src/utils/ so config and core share one source.
 */
export { ERROR_CODES, LegacyArchiveError, ConfigError } from '../utils/errors.js';
export { assertNonEmptyString, assertArray, assertPlainObject, assertBoolean } from '../utils/guards.js';
