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

/**
 * Resolve a path against root and reject attempts to escape the workspace root.
 */
export function resolveWithinRoot(root, candidate, label) {
  const text = ensureString(candidate, label);
  const resolved = text === undefined ? root : resolve(root, text);
  const rel = relative(root, resolved);
  if (rel === '..' || rel.startsWith(`..${sep}`) || isAbsolute(rel)) {
    throw new ConfigError(`${label} must stay inside the root directory`, 'CONFIG_PATH_ESCAPE');
  }
  return resolved;
}

/**
 * Resolve a path against root; sources may legitimately live outside root in
 * dry-run or fixture scenarios, so traversal outside root is allowed here.
 */
export function resolvePath(root, candidate, label) {
  const text = ensureString(candidate, label);
  return text === undefined ? root : resolve(root, text);
}

/**
 * Parse command-line arguments into typed options.
 * Supports both `--flag value` and `--flag=value` forms.
 */
