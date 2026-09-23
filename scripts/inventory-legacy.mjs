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

export async function runInventory(options = {}) {
  const root = resolve(options.root ?? defaultRoot);
  const source = resolve(options.source ?? root);
  const target = join(root, 'docs', 'legacy');
  const dryRun = Boolean(options.dryRun);

  const names = await collectLegacyFiles(source);
  if (names.length === 0) {
    return { moved: 0, bytes: 0, dryRun, target };
  }

  const entries = [];
  for (const name of names) {
    const srcPath = join(source, name);
    const dstPath = join(target, name);
    const buffer = await readFile(srcPath);
    const digest = sha256(buffer);

    if (!dryRun) {
      await mkdir(target, { recursive: true });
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
  const metadataRoot = dryRun ? source : target;
  const indexed = await buildIndexEntries(metadataRoot);
  const byName = new Map(indexed.map((e) => [e.file, e]));
  const merged = entries.map((e) => ({ ...e, ...byName.get(e.file) }));

  if (!dryRun) {
    await mkdir(target, { recursive: true });
    await writeFile(join(root, INDEX_FILE), renderIndex(merged), 'utf8');
    await writeFile(join(root, MANIFEST_FILE), `${JSON.stringify(renderManifest(merged), null, 2)}\n`, 'utf8');
  }

  return {
    moved: merged.length,
    bytes: merged.reduce((sum, e) => sum + e.bytes, 0),
    dryRun,
    target,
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
