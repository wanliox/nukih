import assert from 'node:assert/strict';
import test from 'node:test';
import {
  validateConfig,
  validateManifestData,
  validateSources,
} from '../../src/core/validator/index.js';
import { ERROR_CODES } from '../../src/utils/index.js';
import { buildDocument, createTempDir, writeLegacyFile } from '../../helpers/fixtures.mjs';
import { makeConfig } from '../../helpers/factories.mjs';

test('validateConfig accepts a loaded config and flags legacyDir === root', () => {
  const fixture = { dir: '/tmp/nukih-validator' };
  const config = makeConfig(fixture.dir);
  const result = validateConfig(config);
  assert.equal(result.ok, true);
  assert.equal(result.valid, true);
  assert.deepEqual(result.findings, []);
  assert.ok(Object.isFrozen(result));

  const bad = validateConfig({ ...config, legacyDir: config.root });
  assert.equal(bad.ok, false);
  assert.equal(bad.valid, false);
  assert.equal(bad.findings.length, 1);
  assert.equal(bad.findings[0].code, ERROR_CODES.VALIDATION_FAILED);
  assert.equal(bad.findings[0].field, 'legacyDir');

  assert.throws(() => validateConfig(null), (e) => e.code === ERROR_CODES.MISSING_FIELD);
  assert.throws(() => validateConfig({ ...config, strictNames: 'yes' }), (e) => e.code === ERROR_CODES.INVALID_TYPE);
});

test('validateManifestData checks schema version, files array, and each entry', () => {
  assert.equal(validateManifestData({ version: 1, files: [] }).ok, true);
  assert.equal(validateManifestData({ version: 1, files: [{
    file: 'aaaaa-00001.md', sha256: 'a'.repeat(64), bytes: 12,
  }] }).ok, true);

  const missingFiles = validateManifestData({ version: 2, files: null });
  assert.equal(missingFiles.ok, false);
  assert.deepEqual(missingFiles.findings.map((f) => f.code), [
    ERROR_CODES.INVALID_MANIFEST, ERROR_CODES.INVALID_MANIFEST,
  ]);

  const invalid = validateManifestData({ version: 1, files: [
    { file: '', sha256: 'BAD', bytes: -1 },
    null,
  ] });
  assert.equal(invalid.findings.length, 6);
  assert.ok(invalid.findings.every((f) => f.code === ERROR_CODES.INVALID_MANIFEST));
  assert.throws(() => validateManifestData([]), (e) => e.code === ERROR_CODES.INVALID_TYPE);
});

test('validateSources returns descriptors for valid documents and empty input', async () => {
  const fixture = await createTempDir();
  try {
    const empty = await validateSources(fixture.dir, []);
    assert.equal(empty.ok, true);
    assert.deepEqual(empty.descriptors, []);

    const first = await writeLegacyFile(fixture, 'aaaaa-00001.md');
    const second = await writeLegacyFile(fixture, 'bbbbb-00002.md', { lineEnding: '\n' });
    const result = await validateSources(fixture.dir, [first.name, second.name]);
    assert.equal(result.ok, true);
    assert.equal(result.descriptors.length, 2);
    assert.equal(result.descriptors[0].sha256, first.sha256);
    assert.equal(result.descriptors[0].bytes, first.bytes);
    assert.equal(result.descriptors[0].crlf, true);
    assert.equal(result.descriptors[1].crlf, false);
    assert.ok(Object.isFrozen(result.descriptors));
  } finally {
    await fixture.cleanup();
  }
});

test('validateSources collects findings for unsafe names, missing files, directories and malformed docs', async () => {
  const fixture = await createTempDir();
  try {
    await fixture.write('ccccc-00003.md', 'not a valid digest document');
    await fixture.write('subdir', 'x');
    const result = await validateSources(fixture.dir, [
      '../escape.md',
      'missing.md',
      'subdir',
      'ccccc-00003.md',
    ]);
    assert.equal(result.ok, false);
    assert.equal(result.valid, false);
    assert.equal(result.findings.length, 4);
    assert.equal(result.findings[0].code, ERROR_CODES.VALIDATION_FAILED);
    assert.equal(result.findings[1].code, ERROR_CODES.INVALID_FILE);
    assert.equal(result.findings[2].code, ERROR_CODES.INVALID_FILE);
    assert.equal(result.findings[3].code, ERROR_CODES.INVALID_DOCUMENT);
    assert.equal(result.descriptors.length, 0);
    assert.match(result.findings[3].message, /ccccc-00003\.md/);
    assert.ok(!buildDocument().includes('not a valid'));
  } finally {
    await fixture.cleanup();
  }
});

test('validateSources rejects invalid directory and name-list arguments', async () => {
  await assert.rejects(validateSources('', []), (e) => e.code === ERROR_CODES.MISSING_FIELD);
  await assert.rejects(validateSources('/tmp', 'not-an-array'), (e) => e.code === ERROR_CODES.INVALID_TYPE);
  await assert.rejects(validateSources('/tmp', ['']), (e) => e.code === ERROR_CODES.MISSING_FIELD);
});
