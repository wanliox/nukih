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

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  runVerify(parseArgs(process.argv.slice(2)))
    .then((report) => {
      if (!report.ok) {
        console.error('Legacy archive verification FAILED');
        console.error(JSON.stringify(report, null, 2));
        process.exitCode = 1;
        return;
      }
      console.log(`Legacy archive OK: ${report.expectedCount} files verified byte-for-byte.`);
    })
    .catch((error) => {
      console.error(`verify-legacy: ${error.message}`);
      process.exitCode = 1;
    });
}
