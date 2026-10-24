/**
 * Centralized configuration loading and CLI argument parsing.
 * Boundary validation happens here so core and entrypoint modules can trust
 * the shape of resolved paths and flags.
 */
import { isAbsolute, join, relative, resolve, sep } from 'node:path';
import {
  ConfigError,
  assertNonEmptyString,
  assertPlainObject,
} from '../core/errors.js';
import { CLI_OPTIONS, DEFAULT_ROOT, INDEX_FILE, LAYOUT, MANIFEST_FILE } from './defaults.js';

function ensureBoolean(value, label) {
  if (value === undefined) return false;
  if (typeof value !== 'boolean') {
    throw new ConfigError(`${label} must be a boolean`, 'INVALID_CONFIG');
  }
  return value;
}

function ensureString(value, label) {
  if (value === undefined) return undefined;
  return assertNonEmptyString(value, label, ConfigError);
}
