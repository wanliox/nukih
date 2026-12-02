import assert from 'node:assert/strict';
import test from 'node:test';
import {
  formatSafeLogLine,
  redactSensitive,
  safeLog,
  sanitizeLogText,
} from '../../src/utils/logging/index.js';
import { createLogSink } from '../../mocks/sinks.mjs';

test('sanitizeLogText redacts credentials, strips control chars, and bounds length', () => {
  assert.equal(sanitizeLogText('Authorization: Bearer abc.def-123'), 'Authorization: [REDACTED]');
  assert.equal(sanitizeLogText('api_key=SECRET123&other=ok'), 'api_key=[REDACTED]&other=ok');
  assert.equal(sanitizeLogText('https://user:pass@example.com/path'), 'https://[REDACTED]@example.com/path');
  assert.equal(sanitizeLogText('?token=abc123&page=1'), '?token=[REDACTED]&page=1');
  assert.equal(sanitizeLogText('Bearer xyz789'), '[REDACTED]');
  assert.equal(sanitizeLogText('line\u0000\u001f\r\n  break'), 'line break');
  const bounded = sanitizeLogText('x'.repeat(1000), { maxLength: 64 });
  assert.ok(bounded.length <= 64);
  assert.match(bounded, /\[truncated\]$/);
  assert.equal(sanitizeLogText(null), '');
  assert.equal(sanitizeLogText(undefined), '');
  assert.equal(sanitizeLogText(42), '42');
});

test('redactSensitive hides sensitive keys, buffers and cycles without throwing', () => {
  const cyclic = { name: 'node', password: 'hunter2', token: 'abc' };
  cyclic.self = cyclic;
  cyclic.buffer = Buffer.from('secret bytes');
  const out = redactSensitive(cyclic);
  assert.equal(out.name, 'node');
  assert.equal(out.password, '[REDACTED]');
  assert.equal(out.token, '[REDACTED]');
  assert.equal(out.buffer, '[Buffer 12 bytes]');
  assert.equal(out.self, '[REDACTED]');
  assert.deepEqual(redactSensitive([1, 'a', { apiKey: 'x' }]), [1, 'a', { apiKey: '[REDACTED]' }]);
  assert.equal(redactSensitive(() => {}), undefined);
});

test('formatSafeLogLine and safeLog emit bounded sanitized single-line JSON', () => {
  const line = formatSafeLogLine('WARN', 'Bearer secret', { password: 'p', count: 3 });
  assert.ok(!line.includes('\n'));
  assert.ok(!line.includes('secret'));
  const parsed = JSON.parse(line);
  assert.equal(parsed.level, 'warn');
  assert.equal(parsed.password, '[REDACTED]');
  assert.equal(parsed.count, 3);

  const invalidLevel = JSON.parse(formatSafeLogLine('BAD LEVEL!', 'msg'));
  assert.equal(invalidLevel.level, 'info');

  const sink = createLogSink();
  const emitted = safeLog('error', 'token=abc123', { secret: 'x' }, sink.sink);
  assert.equal(emitted, sink.lastLine);
  assert.equal(sink.count, 1);
  assert.ok(!emitted.includes('abc123'));
});
