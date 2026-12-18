import test from 'node:test';
import assert from 'node:assert/strict';
import { authCookieOptions, contentSecurityPolicy } from '../../src/lib/security/policy.ts';

test('admin cookies are server-only with Secure required in production', () => {
  assert.deepEqual(authCookieOptions(true), { httpOnly: true, secure: true, sameSite: 'lax', path: '/' });
  assert.equal(authCookieOptions(false).httpOnly, true);
  assert.equal(authCookieOptions(false).secure, false);
});

test('production CSP admits nonce scripts but not inline script or eval', () => {
  const csp = contentSecurityPolicy('YWJjMTIz', false);
  const scripts = csp.split(';').find((part) => part.trim().startsWith('script-src'))!;
  assert.ok(scripts.includes("'nonce-YWJjMTIz'"));
  assert.ok(scripts.includes("'strict-dynamic'"));
  assert.equal(scripts.includes("'unsafe-inline'"), false);
  assert.equal(scripts.includes("'unsafe-eval'"), false);
  for (const directive of ["frame-ancestors 'none'", "object-src 'none'", "base-uri 'self'", "form-action 'self'", "connect-src 'self'"]) {
    assert.ok(csp.includes(directive));
  }
  assert.equal(csp.includes('upgrade-insecure-requests'), false, 'loopback production tests must remain HTTP');
});

test('development eval allowance never relaxes production and nonce input cannot inject directives', () => {
  assert.ok(contentSecurityPolicy('YWJjMTIz', true).includes("'unsafe-eval'"));
  for (const bad of ['', "x'; script-src *", 'x\r\nInjected: value']) {
    assert.throws(() => contentSecurityPolicy(bad, false));
  }
});
