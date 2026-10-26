/**
 * Public surface of the core layer.
 * Core modules never depend on config/entrypoints/interfaces; the single
 * import of config/defaults.js provides static layout constants only.
 */
export { renderIndex, renderManifest, parseManifest, parseIndexRows, verifyLegacyArchive } from './archive.js';
export {
  splitLines,
  parseLegacyDocument,
  sha256,
  inspectLegacyFile,
  collectLegacyFiles,
  buildIndexEntries,
} from './document.js';
export { LegacyArchiveError, ConfigError, assertNonEmptyString, assertArray, assertPlainObject } from './errors.js';
