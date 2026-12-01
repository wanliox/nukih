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
