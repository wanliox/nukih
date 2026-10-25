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

export function parseArgs(argv) {
  return parseCliArgs(argv, { defaults: { root: null, source: null, dryRun: false } });
}

export async function runInventory(options = {}) {
  const config = loadConfig(options);
  const { source, legacyDir, indexPath, manifestPath, strictNames, dryRun, indexFile, manifestFile } = config;
  const basePath = indexFile.replace(/\/?INDEX\.md$/, '');

  const names = await collectLegacyFiles(source, { strictNames });
  if (names.length === 0) {
    return { moved: 0, bytes: 0, dryRun, target: legacyDir };
  }

  const entries = [];
  for (const name of names) {
    const srcPath = join(source, name);
    const dstPath = join(legacyDir, name);
    const buffer = await readFile(srcPath);
    const digest = sha256(buffer);

    if (!dryRun) {
      await mkdir(legacyDir, { recursive: true });
      await copyFile(srcPath, dstPath);
      const copied = await readFile(dstPath);
      if (sha256(copied) !== digest || copied.length !== buffer.length) {
        throw new LegacyArchiveError(`Copy verification failed for ${name}`, 'COPY_MISMATCH');
      }
      await unlink(srcPath);
    }

    entries.push({
      file: name,
      bytes: buffer.length,
      sha256: digest,
      crlf: buffer.includes(Buffer.from('\r\n')),
      updatedAt: null,
      column: null,
      topic: null,
      title: null,
      sourceCount: 0,
    });
  }

  // Enrich with parsed metadata from the verified copies (or originals in dry-run).
  const metadataRoot = dryRun ? source : legacyDir;
  const indexed = await buildIndexEntries(metadataRoot);
  const byName = new Map(indexed.map((e) => [e.file, e]));
  const merged = entries.map((e) => ({ ...e, ...byName.get(e.file) }));

  if (!dryRun) {
    await mkdir(legacyDir, { recursive: true });
    await writeFile(indexPath, renderIndex(merged, { basePath }), 'utf8');
    await writeFile(manifestPath, `${JSON.stringify(renderManifest(merged, { basePath }), null, 2)}\n`, 'utf8');
  }

  return {
    moved: merged.length,
    bytes: merged.reduce((sum, e) => sum + e.bytes, 0),
    dryRun,
    target: legacyDir,
  };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const opts = parseArgs(process.argv.slice(2));
  runInventory(opts)
    .then(({ moved, bytes, dryRun, target }) => {
      const verb = dryRun ? 'Discovered' : 'Archived';
      console.log(`${verb} ${moved} legacy file(s) (${bytes} bytes) -> ${target}`);
    })
    .catch((error) => {
      console.error(`inventory-legacy: ${error.message}`);
      process.exitCode = 1;
    });
}
