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
export function validateManifestData(data) {
  assertPlainObject(data, 'Manifest');
  const findings = [];
  if (data.version !== 1) {
    findings.push(issue(ERROR_CODES.INVALID_MANIFEST, 'Manifest must be version 1', { field: 'version' }));
  }
  if (!Array.isArray(data.files)) {
    findings.push(issue(ERROR_CODES.INVALID_MANIFEST, 'Manifest must contain a files array', { field: 'files' }));
    return successResult({ ok: false, valid: false, findings });
  }
  for (const [index, item] of data.files.entries()) {
    if (typeof item?.file !== 'string' || item.file.trim() === '') {
      findings.push(issue(ERROR_CODES.INVALID_MANIFEST, `Manifest file entry ${index} has an invalid file name`, { index }));
    }
    if (typeof item?.sha256 !== 'string' || !/^[0-9a-f]{64}$/.test(item.sha256)) {
      findings.push(issue(ERROR_CODES.INVALID_MANIFEST, `Manifest file entry ${index} has an invalid sha256`, { index }));
    }
    if (!Number.isInteger(item?.bytes) || item.bytes < 0) {
      findings.push(issue(ERROR_CODES.INVALID_MANIFEST, `Manifest file entry ${index} has invalid bytes`, { index }));
    }
  }
  return successResult({ ok: findings.length === 0, valid: findings.length === 0, findings });
}

/**
 * Validate candidate source files before processing: confirm each is a regular
 * readable file, has intact bytes, and parses as a legacy digest document.
 */
export async function validateSources(directory, names) {
  assertNonEmptyString(directory, 'Source directory');
  assertArray(names, 'File names');
  const root = resolve(directory);
  const findings = [];
  const descriptors = [];

  for (const name of names) {
    assertNonEmptyString(name, 'File name');
    if (name !== basename(name) || name === '.' || name === '..') {
      findings.push(issue(ERROR_CODES.VALIDATION_FAILED, `Unsafe file name: ${name}`, { file: name }));
      continue;
    }
    const path = join(root, name);
    let info;
    try {
      info = await stat(path);
    } catch (error) {
      findings.push(issue(ERROR_CODES.INVALID_FILE, `Cannot read source file ${name}`, { file: name, cause: error.message }));
      continue;
    }
    if (!info.isFile()) {
      findings.push(issue(ERROR_CODES.INVALID_FILE, `Not a regular file: ${name}`, { file: name }));
      continue;
    }
    let digestInfo;
    try {
      digestInfo = await readFileWithDigest(path);
    } catch (error) {
      findings.push(issue(ERROR_CODES.INVALID_FILE, `Cannot read source file ${name}`, { file: name, cause: error.message }));
      continue;
    }
    const parsed = parseSourceSafely(digestInfo.buffer.toString('utf8'), name, findings);
    descriptors.push(immutable({
      file: name,
      path,
      bytes: digestInfo.bytes,
      sha256: digestInfo.sha256,
      crlf: digestInfo.crlf,
      metadata: parsed,
    }));
  }

  return successResult({ ok: findings.length === 0, valid: findings.length === 0, findings, descriptors });
}

function parseSourceSafely(text, name, findings) {
  try {
    return parseLegacyDocument(text);
  } catch (error) {
    findings.push(issue(ERROR_CODES.INVALID_DOCUMENT, `${name}: ${error.message}`, { file: name }));
    return null;
  }
}
