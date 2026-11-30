import assert from 'node:assert/strict';
import test from 'node:test';
import {
  CLI_OPTIONS,
  DEFAULT_ROOT,
  INDEX_FILE,
  LAYOUT,
  MANIFEST_FILE,
  RESILIENCE_DEFAULTS,
  RESILIENCE_LIMITS,
  configPath,
  loadConfig,
  parseCliArgs,
  resolvePath,
  resolveWithinRoot,
} from '../../src/config/index.js';
import { ConfigError, ERROR_CODES } from '../../src/utils/index.js';

test('defaults expose frozen layout, naming, and resilience constants', () => {
  assert.ok(Object.isFrozen(LAYOUT));
  assert.ok(Object.isFrozen(RESILIENCE_DEFAULTS));
  assert.ok(Object.isFrozen(RESILIENCE_LIMITS));
  assert.ok(Object.isFrozen(CLI_OPTIONS));
  assert.equal(INDEX_FILE, 'docs/legacy/INDEX.md');
  assert.equal(MANIFEST_FILE, 'docs/legacy/manifest.json');
  assert.match('aaaaa-00001.md', /^[a-z]{5}-\d{5}\.md$/);
  assert.ok(DEFAULT_ROOT.endsWith('nukih') || DEFAULT_ROOT.endsWith('nukih/'));
});

test('loadConfig resolves defaults, freezes output, and is idempotent', () => {
  const config = loadConfig();
  assert.equal(config.root, DEFAULT_ROOT);
  assert.equal(config.source, DEFAULT_ROOT);
  assert.equal(config.legacyDir, `${DEFAULT_ROOT}/docs/legacy`);
  assert.equal(config.indexPath, `${DEFAULT_ROOT}/docs/legacy/INDEX.md`);
  assert.equal(config.manifestPath, `${DEFAULT_ROOT}/docs/legacy/manifest.json`);
  assert.equal(config.strictNames, true);
  assert.equal(config.dryRun, false);
  assert.equal(config.retries, RESILIENCE_DEFAULTS.retries);
  assert.equal(config.retryDelayMs, RESILIENCE_DEFAULTS.retryDelayMs);
  assert.equal(config.timeoutMs, RESILIENCE_DEFAULTS.timeoutMs);
  assert.equal(config.maxLogMessageLength, RESILIENCE_DEFAULTS.maxLogMessageLength);
  assert.ok(Object.isFrozen(config));
  assert.deepEqual(loadConfig(config), config);
});
