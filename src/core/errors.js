/**
 * Backward-compatible re-export of the canonical error classes and guards.
 * Error definitions now live in src/utils/ so config and core share one source.
 */
export {
  ERROR_CODES,
  ERROR_DESCRIPTIONS,
  LegacyArchiveError,
  ConfigError,
  ValidationError,
  describeErrorCode,
  isKnownErrorCode,
  isStructuredError,
} from '../utils/errors.js';
export {
  assertNonEmptyString,
  assertArray,
  assertPlainObject,
  assertBoolean,
  assertRequiredField,
  assertInteger,
  assertSafePath,
  assertSafeIdentifier,
  assertSha256,
  assertHttpUrl,
} from '../utils/guards.js';
export { LIMITS } from '../utils/limits.js';
