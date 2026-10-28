/**
 * Boundary guards used by every pipeline stage.
 * All guards throw a typed error with a stable code instead of relying on
 * implicit JavaScript coercion or ad-hoc checks in business modules.
 */
import { LegacyArchiveError } from './errors.js';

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
