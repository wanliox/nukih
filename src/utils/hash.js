/**
 * Hashing and byte-inspection helpers shared by document processing and
 * archive verification.
 */
import { createHash } from 'node:crypto';
import { LegacyArchiveError } from './errors.js';

const CRLF = Buffer.from('\r\n');

export function sha256(bufferOrString) {
  if (!Buffer.isBuffer(bufferOrString) && typeof bufferOrString !== 'string') {
    throw new LegacyArchiveError('sha256 expects a Buffer or string', 'INVALID_ARGUMENT');
  }
  return createHash('sha256').update(bufferOrString).digest('hex');
}

export function hasCrlf(buffer) {
  if (!Buffer.isBuffer(buffer)) {
    throw new LegacyArchiveError('hasCrlf expects a Buffer', 'INVALID_ARGUMENT');
  }
  return buffer.includes(CRLF);
}

export function isHexDigest(value) {
  return typeof value === 'string' && /^[0-9a-f]{64}$/.test(value);
}
