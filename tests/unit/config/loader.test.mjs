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

test('loadConfig accepts custom options and boundary values', () => {
  const root = '/tmp/nukih-root';
  const config = loadConfig({
    root,
    source: 'input',
    strictNames: false,
    dryRun: true,
    retries: 0,
    retryDelayMs: RESILIENCE_LIMITS.MAX_RETRY_DELAY_MS,
    timeoutMs: 0,
    cleanupOnFailure: false,
    atomicWrites: false,
    failFast: true,
    maxLogMessageLength: RESILIENCE_LIMITS.MIN_LOG_MESSAGE_LENGTH,
  });
  assert.equal(config.source, '/tmp/nukih-root/input');
  assert.equal(config.strictNames, false);
  assert.equal(config.dryRun, true);
  assert.equal(config.retries, 0);
  assert.equal(config.timeoutMs, 0);
  assert.equal(config.failFast, true);
  assert.equal(config.cleanupOnFailure, false);
  assert.equal(config.atomicWrites, false);
  assert.equal(config.maxLogMessageLength, RESILIENCE_LIMITS.MIN_LOG_MESSAGE_LENGTH);
  assert.equal(configPath(config, 'docs/legacy/INDEX.md'), '/tmp/nukih-root/docs/legacy/INDEX.md');
});

test('loadConfig rejects non-objects, invalid flags, out-of-range integers, and escaping paths', () => {
  for (const bad of [null, undefined, [], 'root', 42]) {
    assert.throws(() => loadConfig(bad), (e) => e instanceof ConfigError && e.code === ERROR_CODES.INVALID_TYPE || e.code === ERROR_CODES.MISSING_FIELD);
  }
  assert.throws(() => loadConfig({ retries: -1 }), (e) => e.code === ERROR_CODES.OUT_OF_RANGE);
  assert.throws(() => loadConfig({ retries: RESILIENCE_LIMITS.MAX_RETRIES + 1 }), (e) => e.code === ERROR_CODES.OUT_OF_RANGE);
  assert.throws(() => loadConfig({ retries: 1.5 }), (e) => e.code === ERROR_CODES.INVALID_TYPE);
  assert.throws(() => loadConfig({ timeoutMs: RESILIENCE_LIMITS.MAX_TIMEOUT_MS + 1 }), (e) => e.code === ERROR_CODES.OUT_OF_RANGE);
  assert.throws(() => loadConfig({ retryDelayMs: -1 }), (e) => e.code === ERROR_CODES.OUT_OF_RANGE);
  assert.throws(() => loadConfig({ maxLogMessageLength: 8 }), (e) => e.code === ERROR_CODES.OUT_OF_RANGE);
  assert.throws(() => loadConfig({ strictNames: 'yes' }), (e) => e.code === ERROR_CODES.INVALID_TYPE);
  assert.throws(() => loadConfig({ dryRun: 1 }), (e) => e.code === ERROR_CODES.INVALID_TYPE);
  assert.throws(() => loadConfig({ root: '../escape' }), (e) => e.code === ERROR_CODES.UNSAFE_PATH);
  assert.throws(() => loadConfig({ root: '' }), (e) => e.code === ERROR_CODES.MISSING_FIELD);
  assert.throws(() => loadConfig({ legacyDir: '../outside' }), (e) => e.code === ERROR_CODES.CONFIG_PATH_ESCAPE);
  assert.throws(() => loadConfig({ indexPath: '../../INDEX.md' }), (e) => e.code === ERROR_CODES.CONFIG_PATH_ESCAPE);
});

test('resolveWithinRoot and resolvePath enforce their distinct containment policies', () => {
  const root = '/tmp/nukih-root';
  assert.equal(resolveWithinRoot(root, 'docs', 'docs'), '/tmp/nukih-root/docs');
  assert.equal(resolveWithinRoot(root, undefined, 'docs'), root);
  assert.throws(() => resolveWithinRoot(root, '../outside', 'target'), (e) => e.code === ERROR_CODES.CONFIG_PATH_ESCAPE);
  assert.equal(resolvePath(root, '../fixtures/source', 'source'), '/tmp/fixtures/source');
  assert.throws(() => resolvePath(root, '../a/../../b', 'source'), (e) => e.code === ERROR_CODES.UNSAFE_PATH);
  assert.throws(() => configPath({}, 'INDEX.md'), (e) => e instanceof ConfigError);
  assert.throws(() => configPath({ root }, '../INDEX.md'), (e) => e.code === ERROR_CODES.UNSAFE_PATH);
});

test('parseCliArgs supports --flag value and --flag=value plus custom specs', () => {
  assert.deepEqual(parseCliArgs([]), {});
  assert.deepEqual(parseCliArgs(['--dry-run', '--retries=3', '--root', '/tmp/x']), {
    dryRun: true,
    retries: 3,
    root: '/tmp/x',
  });
  assert.equal(parseCliArgs(['--keep-partial']).cleanupOnFailure, false);
  assert.equal(parseCliArgs(['--fail-fast']).failFast, true);
  assert.deepEqual(parseCliArgs(['--source=input'], {
    defaults: { dryRun: false },
    options: { '--source': { key: 'source', kind: 'string' } },
  }), { dryRun: false, source: 'input' });
});

test('parseCliArgs rejects unknown flags, missing values, bad booleans and bad integers', () => {
  assert.throws(() => parseCliArgs('not-array'), (e) => e.code === ERROR_CODES.INVALID_TYPE);
  assert.throws(() => parseCliArgs([null]), (e) => e.code === ERROR_CODES.MISSING_FIELD);
  assert.throws(() => parseCliArgs(['--unknown']), (e) => e.code === ERROR_CODES.INVALID_ARGUMENT);
  assert.throws(() => parseCliArgs(['--dry-run=true']), (e) => e.code === ERROR_CODES.INVALID_ARGUMENT);
  assert.throws(() => parseCliArgs(['--root']), (e) => e.code === ERROR_CODES.MISSING_FIELD);
  assert.throws(() => parseCliArgs(['--root', '--dry-run']), (e) => e.code === ERROR_CODES.MISSING_FIELD);
  assert.throws(() => parseCliArgs(['--root', '   ']), (e) => e.code === ERROR_CODES.MISSING_FIELD);
  assert.throws(() => parseCliArgs(['--retries', 'abc']), (e) => e.code === ERROR_CODES.INVALID_TYPE);
  assert.throws(() => parseCliArgs(['--retries=2.5']), (e) => e.code === ERROR_CODES.INVALID_TYPE);
  assert.throws(() => parseCliArgs([], { defaults: 'bad' }), (e) => e.code === ERROR_CODES.INVALID_TYPE);
  assert.throws(() => parseCliArgs([], { options: [] }), (e) => e.code === ERROR_CODES.INVALID_TYPE);
  assert.throws(() => parseCliArgs(['--x'], {
    options: { '--x': { key: 'x', kind: 'unknownKind' } },
  }), (e) => e.code === ERROR_CODES.INVALID_CONFIG);
});
