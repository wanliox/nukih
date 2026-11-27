/**
 * Factories producing valid domain objects for unit tests. Overrides are
 * shallow merges so individual test cases can perturb one field at a time.
 */
import { join } from 'node:path';
import { loadConfig } from '../../src/config/index.js';
import { issue } from '../../src/utils/index.js';
import { DEFAULT_UPDATED, buildDocument, makeEntryFixture } from './fixtures.mjs';

export function makeEntry(overrides = {}) {
  return { ...makeEntryFixture(overrides.file ?? 'aaaaa-00001.md'), ...overrides };
}

export function makeDescriptor(overrides = {}) {
  const content = overrides.content ?? buildDocument();
  const entry = makeEntryFixture(overrides.file ?? 'aaaaa-00001.md', { content, ...overrides });
  return {
    file: entry.file,
    path: overrides.path ?? join('/virtual/source', entry.file),
    bytes: entry.bytes,
    sha256: entry.sha256,
    crlf: entry.crlf,
    metadata: overrides.metadata !== undefined ? overrides.metadata : {
      title: entry.title,
      updatedAt: entry.updatedAt,
      column: entry.column,
      topic: entry.topic,
      summary: 'summary',
      body: 'body',
      sources: [],
      sourceCount: entry.sourceCount,
    },
  };
}

export function makeConfig(root, overrides = {}) {
  return loadConfig({ root, ...overrides });
}

export function makeFinding(code, message, details = {}) {
  return issue(code, message, details);
}

export function makeVerification(overrides = {}) {
  return {
    ok: true,
    expectedCount: 1,
    actualCount: 1,
    missing: [],
    unexpected: [],
    mismatched: [],
    indexMismatch: [],
    extraIndexRows: [],
    ...overrides,
  };
}

export const SAMPLE_UPDATED_AT = DEFAULT_UPDATED;
