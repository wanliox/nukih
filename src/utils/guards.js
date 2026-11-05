/**
 * Boundary guards used by every pipeline stage.
 * All guards throw a typed error with a stable code from ERROR_CODES instead of
 * relying on implicit JavaScript coercion or ad-hoc checks in business modules.
 *
 * Legacy guard signatures (value, label, ErrorType) remain supported; the
 * optional fourth argument accepts guard options such as `field`, `maxLength`,
 * `allowEmpty`, `min`, and `max`.
 */
import { ERROR_CODES, LegacyArchiveError } from './errors.js';
import {
  checkCollection,
  checkHttpUrl,
  checkIdentifier,
  checkInteger,
  checkSafePath,
  checkSha256,
  checkString,
} from './limits.js';

export function assertNonEmptyString(value, label, ErrorType = LegacyArchiveError, options = {}) {
  return checkString(value, label, { ErrorType, ...options });
}

export function assertArray(value, label, ErrorType = LegacyArchiveError, options = {}) {
  return checkCollection(value, label, { ErrorType, ...options });
}

export function assertPlainObject(value, label, ErrorType = LegacyArchiveError, options = {}) {
  if (value === undefined || value === null) {
    throw new ErrorType(`${label} is required`, ERROR_CODES.MISSING_FIELD, {
      field: options.field,
      details: { label },
    });
  }
  if (typeof value !== 'object' || Array.isArray(value)) {
    throw new ErrorType(`${label} must be an object`, ERROR_CODES.INVALID_TYPE, {
      field: options.field,
      details: { label, receivedType: Array.isArray(value) ? 'array' : typeof value },
    });
  }
  return value;
}

export function assertBoolean(value, label, ErrorType = LegacyArchiveError, options = {}) {
  if (value === undefined || value === null) {
    throw new ErrorType(`${label} is required`, ERROR_CODES.MISSING_FIELD, {
      field: options.field,
      details: { label },
    });
  }
  if (typeof value !== 'boolean') {
    throw new ErrorType(`${label} must be a boolean`, ERROR_CODES.INVALID_TYPE, {
      field: options.field,
      details: { label, receivedType: typeof value },
    });
  }
  return value;
}
