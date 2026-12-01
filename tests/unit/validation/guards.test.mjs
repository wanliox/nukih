import assert from 'node:assert/strict';
import test from 'node:test';
import {
  ERROR_CODES,
  LIMITS,
  ValidationError,
  assertArray,
  assertBoolean,
  assertHttpUrl,
  assertInteger,
  assertNonEmptyString,
  assertPlainObject,
  assertRequiredField,
  assertSafeIdentifier,
  assertSafePath,
  assertSha256,
} from '../../src/utils/index.js';

const VALID_DIGEST = 'a'.repeat(64);
