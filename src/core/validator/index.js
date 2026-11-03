/**
 * Validator stage: checks structural and boundary invariants before any file
 * is copied, moved, or written. Every finding is returned as a stable,
 * immutable issue rather than throwing mid-way through a mutation.
 */
import { stat } from 'node:fs/promises';
import { basename, join, resolve } from 'node:path';
import {
  ERROR_CODES,
  assertArray,
  assertBoolean,
  assertNonEmptyString,
  assertPlainObject,
  immutable,
  issue,
  readFileWithDigest,
  successResult,
} from '../../utils/index.js';
import { parseLegacyDocument } from '../document.js';

/** Validate an already-loaded config object without repeating loader logic. */
export function validateConfig(config) {
  assertPlainObject(config, 'Configuration');
  const findings = [];
  for (const key of ['root', 'source', 'legacyDir', 'indexPath', 'manifestPath']) {
    assertNonEmptyString(config[key], `config.${key}`);
  }
  assertBoolean(config.strictNames, 'config.strictNames');
  assertBoolean(config.dryRun, 'config.dryRun');
  if (config.legacyDir === config.root) {
    findings.push(issue(ERROR_CODES.VALIDATION_FAILED, 'legacyDir must not be the root directory', { field: 'legacyDir' }));
  }
  return successResult({ ok: findings.length === 0, valid: findings.length === 0, findings });
}

/** Validate a parsed manifest object against the version 1 schema. */
