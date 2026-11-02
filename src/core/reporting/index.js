/**
 * Reporter stage: renders index and manifest artifacts, formats CLI output,
 * and builds immutable verification reports. All rendering delegates to the
 * canonical archive helpers so output stays consistent across entrypoints.
 */
import { LEGACY_DIR } from '../../config/defaults.js';
import {
  ERROR_CODES,
  assertArray,
  assertNonEmptyString,
  immutable,
  issue,
  successResult,
} from '../../utils/index.js';
import { renderIndex, renderManifest } from '../archive.js';
