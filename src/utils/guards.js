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

export function assertBoolean(value, label, ErrorType = LegacyArchiveError) {
  if (typeof value !== 'boolean') {
    throw new ErrorType(`${label} must be a boolean`, 'INVALID_ARGUMENT');
  }
  return value;
}
