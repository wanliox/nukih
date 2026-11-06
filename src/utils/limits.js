/**
 * Published input boundaries for all public APIs. Kept in one place so guards,
 * validators, and documentation agree on the exact numeric limits.
 */
import { ERROR_CODES, LegacyArchiveError } from './errors.js';

export const LIMITS = Object.freeze({
  /** Maximum characters allowed in a single string argument. */
  MAX_STRING_LENGTH: 4096,
  /** Maximum characters in a parsed document title. */
  MAX_TITLE_LENGTH: 512,
  /** Maximum characters in a document summary or body. */
  MAX_TEXT_SECTION_LENGTH: 512_000,
  /** Maximum number of source references in one document. */
  MAX_SOURCES: 2000,
  /** Maximum number of entries in any collection argument. */
  MAX_COLLECTION_SIZE: 5000,
  /** Maximum number of bytes in a single file inspected by the API. */
  MAX_FILE_BYTES: 8 * 1024 * 1024,
  /** Maximum length of a path argument in characters. */
  MAX_PATH_LENGTH: 2048,
  /** Maximum length of a file/directory identifier in characters. */
  MAX_IDENTIFIER_LENGTH: 255,
  /** Minimum and maximum integer option values. */
  MIN_LIMIT: 0,
  MAX_LIMIT: 100_000,
});

const CONTROL_CHARS = /[\u0000-\u001f\u007f]/;
const IDENTIFIER_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._-]*$/;
const PATH_TRAVERSAL = /(^|[\\/])\.\.([\\/]|$)/;
const NULL_BYTE = '\u0000';

/**
 * Validate a string field's type, non-emptiness, length, and control characters.
 * Returns the original string unchanged.
 */
export function checkString(value, label, {
  maxLength = LIMITS.MAX_STRING_LENGTH,
  allowControlCharacters = false,
  ErrorType = LegacyArchiveError,
  field,
} = {}) {
  if (value === undefined || value === null) {
    throw new ErrorType(`${label} is required`, ERROR_CODES.MISSING_FIELD, { field, details: { label } });
  }
  if (typeof value !== 'string') {
    throw new ErrorType(`${label} must be a string`, ERROR_CODES.INVALID_TYPE, {
      field,
      details: { label, receivedType: typeof value },
    });
  }
  if (value.trim() === '') {
    throw new ErrorType(`${label} must not be empty`, ERROR_CODES.MISSING_FIELD, { field, details: { label } });
  }
  if (!Number.isInteger(maxLength) || maxLength < 1) {
    throw new ErrorType('maxLength must be a positive integer', ERROR_CODES.OUT_OF_RANGE, { field: 'maxLength' });
  }
  if (value.length > maxLength) {
    throw new ErrorType(`${label} exceeds maximum length of ${maxLength}`, ERROR_CODES.OUT_OF_RANGE, {
      field,
      details: { label, maxLength, actualLength: value.length },
    });
  }
  if (!allowControlCharacters && CONTROL_CHARS.test(value)) {
    throw new ErrorType(`${label} contains disallowed control characters`, ERROR_CODES.UNSAFE_IDENTIFIER, {
      field,
      details: { label },
    });
  }
  return value;
}

/** Validate that a value is an array within the configured size boundaries. */
export function checkCollection(value, label, {
  minLength = 0,
  maxLength = LIMITS.MAX_COLLECTION_SIZE,
  allowEmpty = minLength === 0,
  ErrorType = LegacyArchiveError,
  field,
} = {}) {
  if (value === undefined || value === null) {
    throw new ErrorType(`${label} is required`, ERROR_CODES.MISSING_FIELD, { field, details: { label } });
  }
  if (!Array.isArray(value)) {
    throw new ErrorType(`${label} must be an array`, ERROR_CODES.INVALID_TYPE, {
      field,
      details: { label, receivedType: typeof value },
    });
  }
  if (!allowEmpty && value.length < Math.max(1, minLength)) {
    throw new ErrorType(`${label} must not be empty`, ERROR_CODES.EMPTY_COLLECTION, { field, details: { label } });
  }
  if (value.length < minLength || value.length > maxLength) {
    throw new ErrorType(`${label} length ${value.length} is outside [${minLength}, ${maxLength}]`, ERROR_CODES.OUT_OF_RANGE, {
      field,
      details: { label, minLength, maxLength, actualLength: value.length },
    });
  }
  return value;
}

/** Validate an integer option within an inclusive range. */
export function checkInteger(value, label, {
  min = LIMITS.MIN_LIMIT,
  max = LIMITS.MAX_LIMIT,
  ErrorType = LegacyArchiveError,
  field,
} = {}) {
  if (value === undefined || value === null) {
    throw new ErrorType(`${label} is required`, ERROR_CODES.MISSING_FIELD, { field, details: { label } });
  }
  if (typeof value !== 'number' || !Number.isInteger(value)) {
    throw new ErrorType(`${label} must be an integer`, ERROR_CODES.INVALID_TYPE, {
      field,
      details: { label, receivedType: typeof value },
    });
  }
  if (value < min || value > max) {
    throw new ErrorType(`${label} must be between ${min} and ${max}`, ERROR_CODES.OUT_OF_RANGE, {
      field,
      details: { label, min, max, value },
    });
  }
  return value;
}

/**
 * Reject unsafe path inputs: null bytes, control characters, traversal
 * segments, and over-long paths. Callers needing root containment should
 * additionally use resolveWithinRoot.
 */
export function checkSafePath(value, label, {
  allowAbsolute = true,
  ErrorType = LegacyArchiveError,
  field,
} = {}) {
  checkString(value, label, { maxLength: LIMITS.MAX_PATH_LENGTH, ErrorType, field });
  if (value.includes(NULL_BYTE)) {
    throw new ErrorType(`${label} contains a null byte`, ERROR_CODES.UNSAFE_PATH, { field, details: { label } });
  }
  if (CONTROL_CHARS.test(value)) {
    throw new ErrorType(`${label} contains control characters`, ERROR_CODES.UNSAFE_PATH, { field, details: { label } });
  }
  if (PATH_TRAVERSAL.test(value) || value === '..' || value === '.') {
    throw new ErrorType(`${label} contains a traversal segment`, ERROR_CODES.UNSAFE_PATH, { field, details: { label } });
  }
  if (!allowAbsolute && (/^[\\/]/.test(value) || /^[A-Za-z]:[\\/]/.test(value))) {
    throw new ErrorType(`${label} must be a relative path`, ERROR_CODES.UNSAFE_PATH, { field, details: { label } });
  }
  return value;
}

/** Reject identifiers that could be used for path injection or unsafe naming. */
export function checkIdentifier(value, label, {
  pattern = IDENTIFIER_PATTERN,
  ErrorType = LegacyArchiveError,
  field,
} = {}) {
  checkString(value, label, {
    maxLength: LIMITS.MAX_IDENTIFIER_LENGTH,
    ErrorType,
    field,
  });
  if (!(pattern instanceof RegExp) || !pattern.test(value)) {
    throw new ErrorType(`${label} is not a safe identifier`, ERROR_CODES.UNSAFE_IDENTIFIER, {
      field,
      details: { label, value },
    });
  }
  return value;
}

/** Validate a lowercase 64-character SHA-256 hex digest. */
export function checkSha256(value, label, { ErrorType = LegacyArchiveError, field } = {}) {
  if (value === undefined || value === null) {
    throw new ErrorType(`${label} is required`, ERROR_CODES.MISSING_FIELD, { field, details: { label } });
  }
  if (typeof value !== 'string') {
    throw new ErrorType(`${label} must be a string`, ERROR_CODES.INVALID_TYPE, { field, details: { label } });
  }
  if (!/^[0-9a-f]{64}$/.test(value)) {
    throw new ErrorType(`${label} must be a lowercase 64-character SHA-256 digest`, ERROR_CODES.INVALID_DIGEST, {
      field,
      details: { label },
    });
  }
  return value;
}

/** Validate a source URL (http/https only, no credentials or whitespace). */
export function checkHttpUrl(value, label, { ErrorType = LegacyArchiveError, field } = {}) {
  checkString(value, label, { maxLength: 2048, ErrorType, field });
  let parsed;
  try {
    parsed = new URL(value);
  } catch {
    throw new ErrorType(`${label} must be a valid http(s) URL`, ERROR_CODES.INVALID_URL, { field, details: { label } });
  }
  if ((parsed.protocol !== 'http:' && parsed.protocol !== 'https:') || parsed.username || parsed.password) {
    throw new ErrorType(`${label} must be an http(s) URL without credentials`, ERROR_CODES.INVALID_URL, {
      field,
      details: { label, protocol: parsed.protocol },
    });
  }
  return value;
}
