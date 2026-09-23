#!/usr/bin/env node
/**
 * Inventory root-level legacy digest markdown files and move unchanged copies
 * into docs/legacy/, generating INDEX.md and manifest.json.
 *
 * Usage:
 *   node scripts/inventory-legacy.mjs [--root <dir>] [--source <dir>] [--dry-run]
 */
import { copyFile, mkdir, readFile, unlink, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  INDEX_FILE,
  LegacyArchiveError,
  MANIFEST_FILE,
  buildIndexEntries,
  collectLegacyFiles,
  renderIndex,
  renderManifest,
  sha256,
} from '../src/legacy.js';

const here = fileURLToPath(new URL('.', import.meta.url));
const defaultRoot = resolve(here, '..');

export function parseArgs(argv) {
  const options = { root: defaultRoot, source: null, dryRun: false };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--dry-run') {
      options.dryRun = true;
    } else if (arg === '--root' || arg === '--source') {
      const value = argv[i + 1];
      if (!value || value.startsWith('--')) {
        throw new LegacyArchiveError(`Missing value for ${arg}`, 'INVALID_ARGUMENT');
      }
      options[arg === '--root' ? 'root' : 'source'] = resolve(value);
      i += 1;
    } else {
      throw new LegacyArchiveError(`Unknown option: ${arg}`, 'INVALID_ARGUMENT');
    }
  }
  options.source ??= options.root;
  return options;
}

