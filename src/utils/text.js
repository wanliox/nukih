/**
 * Text normalization and escaping helpers shared by parsing and reporting.
 */
import { assertNonEmptyString } from './guards.js';

/** Split text into lines regardless of CRLF, LF, or CR line endings. */
export function splitLines(text) {
  assertNonEmptyString(text, 'Document text');
  return text.replace(/\r\n/g, '\n').replace(/\r/g, '\n').split('\n');
}

/** Escape a value for safe inclusion in a Markdown table cell. */
export function escapeCell(value) {
  const text = value === null || value === undefined ? '' : String(value);
  return text.replace(/\|/g, '\\|').replace(/\r?\n/g, ' ');
}

/** Trim and drop blank lines, preserving original order. */
export function compactLines(lines) {
  return lines.map((line) => line.trim()).filter(Boolean);
}
