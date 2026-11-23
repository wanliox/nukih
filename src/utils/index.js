/**
 * Public surface of shared utility helpers.
 * Business modules should import common guards, text, hash, fs, limits, and
 * result helpers from here rather than duplicating them per component.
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
} from './errors.js';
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
} from './guards.js';
export { LIMITS } from './limits.js';
export { splitLines, escapeCell, compactLines } from './text.js';
export { sha256, hasCrlf, isHexDigest } from './hash.js';
export { listMarkdownFiles, readFileWithDigest, copyAndVerify, writeUtf8, joinPath } from './fs.js';
export { immutable, successResult, failureResult, issue } from './results.js';
export { sanitizeLogText, redactSensitive, formatSafeLogLine, safeLog } from './logging/index.js';
