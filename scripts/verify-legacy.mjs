#!/usr/bin/env node
/**
 * Verify that docs/legacy/ contains byte-for-byte intact copies listed in
 * manifest.json and INDEX.md, and that no legacy files remain at the root.
 *
 * Usage: node scripts/verify-legacy.mjs [--root <dir>]
 */
import { readdir } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { LegacyArchiveError, verifyLegacyArchive } from '../src/legacy.js';

const here = fileURLToPath(new URL('.', import.meta.url));
const defaultRoot = resolve(here, '..');
const LEGACY_NAME = /^[a-z]{5}-\d{5}\.md$/;

export function parseArgs(argv) {
  let root = defaultRoot;
  for (let i = 0; i < argv.length; i += 1) {
    if (argv[i] === '--root') {
      const value = argv[i + 1];
      if (!value || value.startsWith('--')) {
        throw new LegacyArchiveError('Missing value for --root', 'INVALID_ARGUMENT');
      }
      root = resolve(value);
      i += 1;
    } else {
      throw new LegacyArchiveError(`Unknown option: ${argv[i]}`, 'INVALID_ARGUMENT');
    }
  }
  return { root };
}

export async function runVerify(options = {}) {
  const root = resolve(options.root ?? defaultRoot);
  const legacyDir = join(root, 'docs', 'legacy');
  const report = await verifyLegacyArchive(legacyDir);
  const rootLeftovers = (await readdir(root, { withFileTypes: true }))
    .filter((entry) => entry.isFile() && LEGACY_NAME.test(entry.name))
    .map((entry) => entry.name)
    .sort();

  return { ...report, rootLeftovers, ok: report.ok && rootLeftovers.length === 0 };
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
