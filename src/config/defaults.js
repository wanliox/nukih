/**
 * Static layout and resilience defaults for the digest archive.
 * Configuration lives in its own layer so CLI and core modules share one
 * source of truth for paths, naming rules, and default values.
 */
import { fileURLToPath } from 'node:url';

export const CONFIG_VERSION = 1;

export const LAYOUT = Object.freeze({
  core: 'src/core',
  config: 'src/config',
  entrypoints: 'src/entrypoints',
  services: 'src/services',
  interfaces: 'src/interfaces',
  legacyShims: 'src/legacy-shims',
  docs: 'docs',
  legacyDir: 'docs/legacy',
  indexFile: 'docs/legacy/INDEX.md',
  manifestFile: 'docs/legacy/manifest.json',
});

export const LEGACY_DIR = LAYOUT.legacyDir;
export const INDEX_FILE = LAYOUT.indexFile;
export const MANIFEST_FILE = LAYOUT.manifestFile;

/** Root-level digest archives use a five-letter/five-digit basename. */
export const LEGACY_FILENAME = /^[a-z]{5}-\d{5}\.md$/;

/** Default repository root derived from src/config/ location. */
export const DEFAULT_ROOT = fileURLToPath(new URL('../..', import.meta.url));

/**
 * Default resilience policy. All values are validated by loadConfig; invalid
 * settings fail fast with a ConfigError instead of falling back silently.
 */
export const RESILIENCE_DEFAULTS = Object.freeze({
  /** Number of retries after the first failed attempt (0 disables retries). */
  retries: 2,
  /** Base delay in milliseconds between retries. */
  retryDelayMs: 25,
  /** Per-operation timeout in milliseconds (0 disables the timeout). */
  timeoutMs: 15_000,
  /** Remove partially copied destination files when an archive step fails. */
  cleanupOnFailure: true,
  /** Write index/manifest via a temporary file and atomic rename. */
  atomicWrites: true,
  /** Stop processing remaining files after the first failure. */
  failFast: false,
  /** Maximum characters in any sanitized log message. */
  maxLogMessageLength: 512,
});

/** Inclusive bounds for numeric resilience settings. */
export const RESILIENCE_LIMITS = Object.freeze({
  MAX_RETRIES: 5,
  MAX_RETRY_DELAY_MS: 5_000,
  MAX_TIMEOUT_MS: 120_000,
  MIN_LOG_MESSAGE_LENGTH: 32,
  MAX_LOG_MESSAGE_LENGTH: 4_096,
});

export const CLI_OPTIONS = Object.freeze({
  '--root': { key: 'root', kind: 'path' },
  '--source': { key: 'source', kind: 'path' },
  '--dry-run': { key: 'dryRun', kind: 'boolean' },
  '--retries': { key: 'retries', kind: 'integer' },
  '--retry-delay': { key: 'retryDelayMs', kind: 'integer' },
  '--timeout': { key: 'timeoutMs', kind: 'integer' },
  '--keep-partial': { key: 'cleanupOnFailure', kind: 'boolean', invert: true },
  '--fail-fast': { key: 'failFast', kind: 'boolean' },
});
