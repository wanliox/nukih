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

