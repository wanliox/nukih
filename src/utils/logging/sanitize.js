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
