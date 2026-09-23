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
