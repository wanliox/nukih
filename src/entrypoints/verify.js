#!/usr/bin/env node
/**
 * Verify that docs/legacy/ contains byte-for-byte intact copies listed in
 * manifest.json and INDEX.md, and that no legacy files remain at the root.
 *
 * Usage: node src/entrypoints/verify.js [--root <dir>]
 */
import { readdir } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadConfig, parseCliArgs } from '../config/index.js';
import { LEGACY_FILENAME } from '../config/defaults.js';
import { verifyLegacyArchive } from '../core/index.js';

export function parseArgs(argv) {
  return parseCliArgs(argv, { defaults: { root: null } });
}

export async function runVerify(options = {}) {
  const config = loadConfig(options);
  const { root, legacyDir } = config;
  const report = await verifyLegacyArchive(legacyDir);
  const rootLeftovers = (await readdir(root, { withFileTypes: true }))
    .filter((entry) => entry.isFile() && LEGACY_FILENAME.test(entry.name))
    .map((entry) => entry.name)
    .sort();

  return {
    ...report,
    verifiedFiles: join(legacyDir, 'manifest.json'),
    rootLeftovers,
    ok: report.ok && rootLeftovers.length === 0,
  };
}
