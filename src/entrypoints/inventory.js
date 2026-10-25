#!/usr/bin/env node
/**
 * Inventory root-level legacy digest markdown files and move unchanged copies
 * into docs/legacy/, generating INDEX.md and manifest.json.
 *
 * Usage:
 *   node src/entrypoints/inventory.js [--root <dir>] [--source <dir>] [--dry-run]
 */
import { copyFile, mkdir, readFile, unlink, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadConfig, parseCliArgs } from '../config/index.js';
import {
  LegacyArchiveError,
  buildIndexEntries,
  collectLegacyFiles,
  renderIndex,
  renderManifest,
  sha256,
} from '../core/index.js';
