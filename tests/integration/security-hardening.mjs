import { assertReleaseApi } from '../support/local-target.mjs';
// Actual production-browser security contract. Run serially with all Auth tests.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const fixture = JSON.parse(readFileSync(process.env.LOCAL_SUPABASE_FIXTURE, 'utf8'));
assertReleaseApi(fixture.apiUrl);
const base = process.env.LOCAL_APP_URL ?? 'http://127.0.0.1:3102';
assert.equal(new URL(base).hostname, '127.0.0.1');
const expected = { 'x-frame-options': 'DENY', 'x-content-type-options': 'nosniff',
  'referrer-policy': 'strict-origin-when-cross-origin',
  'strict-transport-security': 'max-age=31536000' };
const nonces = new Set();
for (const path of ['/', '/admin/login', '/publikasi/res-1', '/missing-hardening-page']) {
  const response = await fetch(`${base}${path}`, { headers: { 'x-nonce': 'caller-controlled',
    'Content-Security-Policy': 'script-src *' } });
  for (const [key, value] of Object.entries(expected)) assert.equal(response.headers.get(key), value, `${path}: ${key}`);
  const csp = response.headers.get('content-security-policy');
  assert.ok(csp?.includes("frame-ancestors 'none'"), path);
  assert.ok(!csp.includes('caller-controlled') && !csp.includes("'unsafe-eval'"));
  const nonce = csp.match(/'nonce-([^']+)'/)?.[1];
  assert.ok(nonce && !nonces.has(nonce), 'nonce must be fresh and server-generated');
  nonces.add(nonce);
}
const { chromium } = await import(process.env.UI_PLAYWRIGHT_MODULE ? pathToFileURL(resolve(process.env.UI_PLAYWRIGHT_MODULE)).href : 'playwright');
const browser = await chromium.launch({ channel: process.env.UI_BROWSER_CHANNEL || undefined, headless: true });
try {
  const context = await browser.newContext();
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto(`${base}/admin/login`, { waitUntil: 'networkidle' });
  const admin = fixture.users.find((user) => user.kind === 'admin');
  await page.getByLabel('Email', { exact: true }).fill(admin.email);
  await page.getByLabel('Password', { exact: true }).fill(admin.password);
  await page.getByRole('button', { name: 'Masuk', exact: true }).click();
  await page.waitForURL(`${base}/admin`);
  await page.getByRole('heading', { name: 'Ringkasan', exact: true }).waitFor();
  const cookies = (await context.cookies()).filter((cookie) => cookie.name.startsWith('sb-'));
  assert.ok(cookies.length > 0);
  assert.ok(cookies.every(({ httpOnly, secure, sameSite }) => httpOnly && secure && sameSite === 'Lax'));
  assert.equal(await page.evaluate(() => document.cookie.includes('sb-')), false);
  assert.deepEqual(await page.evaluate(() => Object.keys(localStorage).filter((key) => key.startsWith('sb-'))), []);
  const response = await page.reload({ waitUntil: 'networkidle' });
  assert.ok(response.headers()['cache-control'].includes('no-store'));
  await page.getByRole('heading', { name: 'Ringkasan', exact: true }).waitFor();
  // Simulate expired stored session metadata (not a forged JWT). Only the
  // server can use the HttpOnly refresh token; no secret is printed or saved.
  const sessionCookies = (await context.cookies()).filter((cookie) => /-auth-token(?:\.\d+)?$/.test(cookie.name))
    .sort((a, b) => Number(a.name.match(/\.(\d+)$/)?.[1] ?? 0) - Number(b.name.match(/\.(\d+)$/)?.[1] ?? 0));
  const decodeSession = (entries) => {
    const encoded = entries.map((cookie) => cookie.value).join('');
    assert.ok(encoded.startsWith('base64-'), 'SDK cookie encoding contract');
    return JSON.parse(Buffer.from(encoded.slice(7), 'base64url').toString('utf8'));
  };
  const session = decodeSession(sessionCookies);
  const encodedExpired = `base64-${Buffer.from(JSON.stringify({ ...session, expires_at: 1 })).toString('base64url')}`;
  const name = sessionCookies[0].name.replace(/\.\d+$/, '');
  await context.clearCookies({ name: /-auth-token(?:\.\d+)?$/ });
  const chunks = encodedExpired.match(/.{1,3000}/g);
  await context.addCookies(chunks.map((value, index) => ({
    ...sessionCookies[0], name: chunks.length === 1 ? name : `${name}.${index}`, value,
  })));
  await page.reload({ waitUntil: 'networkidle' });
  await page.getByRole('heading', { name: 'Ringkasan', exact: true }).waitFor();
  const refreshedCookies = (await context.cookies()).filter((cookie) => /-auth-token(?:\.\d+)?$/.test(cookie.name))
    .sort((a, b) => Number(a.name.match(/\.(\d+)$/)?.[1] ?? 0) - Number(b.name.match(/\.(\d+)$/)?.[1] ?? 0));
  assert.ok(decodeSession(refreshedCookies).refresh_token !== session.refresh_token, 'Server rotates an expired session refresh token');
  assert.ok(refreshedCookies.every(({ httpOnly, secure, sameSite }) => httpOnly && secure && sameSite === 'Lax'));
  assert.deepEqual(errors, [], 'framework hydration and authenticated navigation work with enforced CSP');
  await page.evaluate(() => {
    globalThis.__hardeningViolation = [];
    document.addEventListener('securitypolicyviolation', (event) => globalThis.__hardeningViolation.push(event.effectiveDirective));
    // strict-dynamic intentionally trusts scripts created by trusted scripts.
    // An inline event handler is untrusted even when the element is DOM-created.
    const trigger = document.createElement('button');
    trigger.setAttribute('onclick', 'globalThis.__untrustedScriptRan = true');
    document.body.append(trigger);
    trigger.click();
    trigger.remove();
  });
  await page.waitForFunction(() => globalThis.__hardeningViolation.includes('script-src-attr'));
  assert.equal(await page.evaluate(() => globalThis.__untrustedScriptRan), undefined);
  await page.getByRole('button', { name: 'Keluar', exact: true }).click();
  await page.waitForURL(`${base}/admin/login`);
  await page.goto(`${base}/admin/riset`, { waitUntil: 'networkidle' });
  await page.getByRole('heading', { name: 'Akses ditolak', exact: true }).waitFor();
  console.log('PASS: production security headers, fresh nonces/caller-header rejection, CSP hydration and inline-handler blocking, HttpOnly/Secure/Lax cookies, no JS/localStorage token, server refresh/rotation, no-store and logout denial.');
} finally { await browser.close(); }
