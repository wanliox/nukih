/**
 * Safe logging helpers: strip control characters, redact credentials and
 * sensitive payloads, and bound log size before anything reaches stderr/stdout.
 * Log lines never include raw file contents or full request/response bodies.
 */
import { LIMITS } from '../limits.js';

const SENSITIVE_KEY = /^(.*(?:token|secret|password|passwd|authorization|api[_-]?key|access[_-]?key|cookie|credential|private[_-]?key).*)$/i;
const REDACTED = '[REDACTED]';

const REDACTION_PATTERNS = [
  // Authorization headers and token assignments
  /(authorization\s*[:=]\s*)(?:bearer\s+)?\S+/gi,
  /\b((?:api[_-]?key|access[_-]?token|refresh[_-]?token|id[_-]?token|secret|password|passwd|token)\s*[:=]\s*)("[^"]*"|'[^']*'|[^\s,;}\]]+)/gi,
  // URL userinfo: scheme://user:pass@host
  /([a-z][a-z0-9+.-]*:\/\/)([^/\s:@]+):([^/\s@]+)@/gi,
  // Sensitive query parameters
  /([?&](?:token|access_token|api_key|key|secret|password|sig|signature)=)[^&\s]+/gi,
  // Bearer tokens in free-form text
  /\bBearer\s+[A-Za-z0-9._~+/=-]+/gi,
];

/** Redact sensitive substrings and control characters from a log message. */
export function sanitizeLogText(text, { maxLength = LIMITS.MAX_STRING_LENGTH } = {}) {
  let value = typeof text === 'string' ? text : String(text ?? '');
  if (!Number.isInteger(maxLength) || maxLength < 16) {
    maxLength = LIMITS.MAX_STRING_LENGTH;
  }
  for (const pattern of REDACTION_PATTERNS) {
    value = value.replace(pattern, (match, ...groups) => {
      // Preserve the leading key/separator when a capture group exists.
      const prefix = groups.find((g) => typeof g === 'string' && g !== undefined);
      return prefix !== undefined ? `${prefix}${REDACTED}` : REDACTED;
    });
  }
  value = value.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim();
  if (value.length > maxLength) {
    value = `${value.slice(0, maxLength - 12)}...[truncated]`;
  }
  return value;
}

/** Return a JSON-safe copy of metadata with sensitive keys and values redacted. */
export function redactSensitive(value, seen = new WeakSet(), depth = 0) {
  if (value === null || typeof value !== 'object') {
    if (typeof value === 'string') return sanitizeLogText(value);
    if (typeof value === 'number' || typeof value === 'boolean') return value;
    return undefined;
  }
  if (depth > 4 || seen.has(value)) return REDACTED;
  seen.add(value);

  if (Array.isArray(value)) {
    return value.slice(0, 20).map((item) => redactSensitive(item, seen, depth + 1));
  }
  if (Buffer.isBuffer(value)) return `[Buffer ${value.length} bytes]`;

  const out = {};
  for (const key of Object.keys(value)) {
    if (SENSITIVE_KEY.test(key)) {
      out[key] = REDACTED;
      continue;
    }
    const clean = redactSensitive(value[key], seen, depth + 1);
    if (clean !== undefined) out[key] = clean;
  }
  return out;
}

/**
 * Build a single bounded, sanitized JSON log line.
 * Only scalar and shallow metadata is emitted; errors contribute a code and
 * sanitized message, never a stack trace or full payload.
 */
export function formatSafeLogLine(level, message, meta = {}, { maxLength = LIMITS.MAX_STRING_LENGTH } = {}) {
  const safeLevel = typeof level === 'string' && /^[a-z]+$/i.test(level) ? level.toLowerCase() : 'info';
  const entry = {
    level: safeLevel,
    message: sanitizeLogText(message, { maxLength }),
    ...redactSensitive(meta ?? {}),
  };
  return JSON.stringify(entry);
}

/** Emit a sanitized log line through a pluggable sink (defaults to console.error). */
export function safeLog(level, message, meta = {}, sink = console.error, options = {}) {
  const line = formatSafeLogLine(level, message, meta, options);
  if (typeof sink === 'function') sink(line);
  return line;
}
