/**
 * Shared fixtures for legacy digest documents and temporary workspace trees.
 * Every fixture is isolated in its own OS temp directory and cleaned up by the
 * caller via `cleanup()` or `using` / `await using` where supported.
 */
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { sha256 } from '../../src/utils/index.js';

export const DEFAULT_TITLE = '第六届中国（厦门）国际跨境电商展览会将凸显对接实效';
export const DEFAULT_UPDATED = '09-24 2026-09-24 00:29(UTC+8)';
export const DEFAULT_COLUMN = 'AI Builders Digest';

/** Build a well-formed legacy document with configurable sections and line endings. */
