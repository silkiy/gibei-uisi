import test from 'node:test';
import assert from 'node:assert/strict';
import config from '../../next.config.mjs';

test('all routes receive anti-framing, MIME, privacy and HTTPS hardening headers', async () => {
  const rules = await config.headers();
  const rule = rules.find((entry: { source: string }) => entry.source === '/:path*');
  assert.ok(rule);
  const headers = Object.fromEntries(rule.headers.map(({ key, value }: { key: string; value: string }) => [key.toLowerCase(), value]));
  assert.equal(headers['x-content-type-options'], 'nosniff');
  assert.equal(headers['x-frame-options'], 'DENY');
  assert.equal(headers['referrer-policy'], 'strict-origin-when-cross-origin');
  assert.equal(headers['permissions-policy'], 'camera=(), microphone=(), geolocation=()');
  assert.equal(headers['strict-transport-security'], 'max-age=31536000');
  assert.equal(headers['strict-transport-security'].includes('includeSubDomains'), false);
});
