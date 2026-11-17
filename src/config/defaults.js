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

export const CLI_OPTIONS = Object.freeze({
  '--root': { key: 'root', kind: 'path' },
  '--source': { key: 'source', kind: 'path' },
  '--dry-run': { key: 'dryRun', kind: 'boolean' },
});
