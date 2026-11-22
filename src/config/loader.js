/**
 * Centralized configuration loading and CLI argument parsing.
 * Boundary validation happens here so core and service modules can trust
 * the shape of resolved paths, flags, and resilience settings. Missing or
 * invalid settings fail fast with a typed ConfigError carrying a stable code.
 */
import { isAbsolute, join, relative, resolve, sep } from 'node:path';
import {
  ConfigError,
  ERROR_CODES,
  assertBoolean,
  assertInteger,
  assertNonEmptyString,
  assertPlainObject,
  assertSafePath,
} from '../utils/index.js';
import {
  CLI_OPTIONS,
  DEFAULT_ROOT,
  INDEX_FILE,
  LAYOUT,
  MANIFEST_FILE,
  RESILIENCE_DEFAULTS,
  RESILIENCE_LIMITS,
} from './defaults.js';

function ensureBoolean(value, label, defaultValue) {
  if (value === undefined) return defaultValue;
  return assertBoolean(value, label, ConfigError, { field: label });
}

function ensureString(value, label) {
  if (value === undefined) return undefined;
  return assertNonEmptyString(value, label, ConfigError, { field: label });
}

function ensureInteger(value, label, min, max, defaultValue) {
  if (value === undefined) return defaultValue;
  const parsed = assertInteger(value, label, {
    min,
    max,
    ErrorType: ConfigError,
    field: label,
  });
  return parsed;
}

/**
 * Resolve a path against root and reject attempts to escape the workspace root.
 */
export function resolveWithinRoot(root, candidate, label) {
  const text = ensureString(candidate, label);
  const resolved = text === undefined ? root : resolve(root, text);
  const rel = relative(root, resolved);
  if (rel === '..' || rel.startsWith(`..${sep}`) || isAbsolute(rel)) {
    throw new ConfigError(`${label} must stay inside the root directory`, ERROR_CODES.CONFIG_PATH_ESCAPE, {
      field: label,
    });
  }
  return resolved;
}

/**
 * Resolve a path against root; sources may legitimately live outside root in
 * dry-run or fixture scenarios, so traversal outside root is allowed here.
 */
export function resolvePath(root, candidate, label) {
  const text = ensureString(candidate, label);
  if (text === undefined) return root;
  assertSafePath(text, label, { ErrorType: ConfigError, field: label });
  return resolve(root, text);
}

/**
 * Parse command-line arguments into typed options.
 * Supports both `--flag value` and `--flag=value` forms.
 */
export function parseCliArgs(argv = [], { defaults = {}, options = CLI_OPTIONS } = {}) {
  if (!Array.isArray(argv)) {
    throw new ConfigError('argv must be an array', ERROR_CODES.INVALID_TYPE, { field: 'argv' });
  }
  assertPlainObject(defaults, 'defaults', ConfigError, { field: 'defaults' });
  assertPlainObject(options, 'options', ConfigError, { field: 'options' });

  const result = { ...defaults };
  for (let i = 0; i < argv.length; i += 1) {
    const token = assertNonEmptyString(argv[i], 'Argument', ConfigError);
    const eq = token.indexOf('=');
    const flag = eq === -1 ? token : token.slice(0, eq);
    const inlineValue = eq === -1 ? undefined : token.slice(eq + 1);
    const spec = options[flag];
    if (!spec) {
      throw new ConfigError(`Unknown option: ${flag}`, ERROR_CODES.INVALID_ARGUMENT, { field: 'argv' });
    }

    if (spec.kind === 'boolean') {
      if (inlineValue !== undefined) {
        throw new ConfigError(`Option ${flag} does not take a value`, ERROR_CODES.INVALID_ARGUMENT, { field: flag });
      }
      result[spec.key] = spec.invert ? false : true;
      continue;
    }

    let value = inlineValue;
    if (value === undefined) {
      value = argv[i + 1];
      if (value === undefined || value === '' || value.startsWith('--')) {
        throw new ConfigError(`Missing value for ${flag}`, ERROR_CODES.MISSING_FIELD, { field: flag });
      }
      i += 1;
    }
    if (value.trim() === '') {
      throw new ConfigError(`Missing value for ${flag}`, ERROR_CODES.MISSING_FIELD, { field: flag });
    }

    if (spec.kind === 'integer') {
      if (!/^[+-]?\d+$/.test(value)) {
        throw new ConfigError(`Option ${flag} requires an integer`, ERROR_CODES.INVALID_TYPE, { field: flag });
      }
      result[spec.key] = Number(value);
      continue;
    }
    if (spec.kind !== 'path' && spec.kind !== 'string') {
      throw new ConfigError(`Unsupported option kind for ${flag}`, ERROR_CODES.INVALID_CONFIG, { field: flag });
    }
    result[spec.key] = spec.kind === 'path' ? resolve(value) : value;
  }
  return result;
}

/**
 * Build a fully validated configuration from raw CLI or programmatic options.
 * Calling loadConfig on an already-loaded config is idempotent. Every setting
 * is explicitly validated; there is no silent coercion of invalid values.
 */
export function loadConfig(options = {}) {
  assertPlainObject(options, 'Configuration', ConfigError, { field: 'options' });

  const root = resolvePath(DEFAULT_ROOT, options.root, 'root');
  const source = resolvePath(root, options.source ?? root, 'source');
  const legacyDir = resolveWithinRoot(root, options.legacyDir ?? LAYOUT.legacyDir, 'legacyDir');
  const indexPath = resolveWithinRoot(root, options.indexPath ?? INDEX_FILE, 'indexPath');
  const manifestPath = resolveWithinRoot(root, options.manifestPath ?? MANIFEST_FILE, 'manifestPath');
  const strictNames = ensureBoolean(options.strictNames, 'strictNames', true);
  const dryRun = ensureBoolean(options.dryRun, 'dryRun', false);

  const retries = ensureInteger(
    options.retries, 'retries', 0, RESILIENCE_LIMITS.MAX_RETRIES, RESILIENCE_DEFAULTS.retries,
  );
  const retryDelayMs = ensureInteger(
    options.retryDelayMs, 'retryDelayMs', 0, RESILIENCE_LIMITS.MAX_RETRY_DELAY_MS, RESILIENCE_DEFAULTS.retryDelayMs,
  );
  const timeoutMs = ensureInteger(
    options.timeoutMs, 'timeoutMs', 0, RESILIENCE_LIMITS.MAX_TIMEOUT_MS, RESILIENCE_DEFAULTS.timeoutMs,
  );
  const maxLogMessageLength = ensureInteger(
    options.maxLogMessageLength,
    'maxLogMessageLength',
    RESILIENCE_LIMITS.MIN_LOG_MESSAGE_LENGTH,
    RESILIENCE_LIMITS.MAX_LOG_MESSAGE_LENGTH,
    RESILIENCE_DEFAULTS.maxLogMessageLength,
  );

  return Object.freeze({
    root,
    source,
    legacyDir,
    indexPath,
    manifestPath,
    strictNames,
    dryRun,
    retries,
    retryDelayMs,
    timeoutMs,
    cleanupOnFailure: ensureBoolean(options.cleanupOnFailure, 'cleanupOnFailure', RESILIENCE_DEFAULTS.cleanupOnFailure),
    atomicWrites: ensureBoolean(options.atomicWrites, 'atomicWrites', RESILIENCE_DEFAULTS.atomicWrites),
    failFast: ensureBoolean(options.failFast, 'failFast', RESILIENCE_DEFAULTS.failFast),
    maxLogMessageLength,
    defaultRoot: DEFAULT_ROOT,
    indexFile: INDEX_FILE,
    manifestFile: MANIFEST_FILE,
  });
}

/** Convenience helper for entrypoints that need a target file path. */
export function configPath(config, relativeFile) {
  assertPlainObject(config, 'Configuration', ConfigError, { field: 'config' });
  assertSafePath(relativeFile, 'relativeFile', { ErrorType: ConfigError, field: 'relativeFile' });
  return join(config.root, relativeFile);
}
