/**
 * Public surface of the configuration layer.
 */
export {
  CONFIG_VERSION,
  LAYOUT,
  LEGACY_DIR,
  INDEX_FILE,
  MANIFEST_FILE,
  LEGACY_FILENAME,
  DEFAULT_ROOT,
  RESILIENCE_DEFAULTS,
  RESILIENCE_LIMITS,
  CLI_OPTIONS,
} from './defaults.js';
export { parseCliArgs, loadConfig, resolvePath, resolveWithinRoot, configPath } from './loader.js';
