import { assertReleaseApi } from '../support/local-target.mjs';
// Local-only browser checks for the admin entry screen; no content mutations.
import assert from 'node:assert/strict';
import { mkdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const fixture = JSON.parse(readFileSync(process.env.LOCAL_SUPABASE_FIXTURE, 'utf8'));
assertReleaseApi(fixture.apiUrl);
const base = process.env.LOCAL_APP_URL ?? 'http://127.0.0.1:3101';
assert.equal(new URL(base).hostname, '127.0.0.1');
const { chromium } = await import(process.env.UI_PLAYWRIGHT_MODULE ? pathToFileURL(resolve(process.env.UI_PLAYWRIGHT_MODULE)).href : 'playwright');
const { default: AxeBuilder } = await import(process.env.UI_AXE_MODULE ? pathToFileURL(resolve(process.env.UI_AXE_MODULE)).href : '@axe-core/playwright');
const browser = await chromium.launch({ channel: process.env.UI_BROWSER_CHANNEL || undefined, headless: true });
const context = await browser.newContext();
const page = await context.newPage();
page.setDefaultNavigationTimeout(90000);
page.setDefaultTimeout(30000);
mkdirSync('artifacts/admin-ui', { recursive: true });
const errors = [];
page.on('pageerror', (error) => errors.push(error.message));
try {
  for (const width of [320, 640, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(`${base}/admin/login`, { waitUntil: 'networkidle' });
    await page.waitForFunction(() => document.title === 'Masuk ke admin | GIBEI UISI');
    const password = page.getByLabel('Password', { exact: true });
    assert.equal(await password.getAttribute('type'), 'password');
    await page.getByRole('button', { name: 'Tampilkan password', exact: true }).click();
    assert.equal(await password.getAttribute('type'), 'text');
    await page.getByRole('button', { name: 'Sembunyikan password', exact: true }).click();
    assert.equal(await password.getAttribute('type'), 'password');
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
    assert.equal(await page.getByLabel('Email', { exact: true }).getAttribute('autocomplete'), 'email');
    assert.equal(await password.getAttribute('autocomplete'), 'current-password');
    const audit = await new AxeBuilder({ page }).analyze();
    assert.deepEqual(audit.violations.map(({ id }) => id), []);
    await page.screenshot({ path: `artifacts/admin-ui/login-${width}.png`, fullPage: true });
  }
  const email = page.getByLabel('Email', { exact: true });
  await email.fill('invalid-local-review@example.test');
  await page.getByLabel('Password', { exact: true }).fill('Incorrect-local-test-password');
  await page.getByRole('button', { name: 'Masuk', exact: true }).click();
  await page.getByRole('alert').filter({ hasText: 'Email atau password salah.' }).waitFor();
  assert.equal(await email.inputValue(), 'invalid-local-review@example.test', 'failed login retains only the email');
  assert.equal(await page.getByLabel('Password', { exact: true }).inputValue(), '');
  assert.deepEqual((await new AxeBuilder({ page }).analyze()).violations.map(({ id }) => id), []);
  await page.goto(`${base}/admin/divisi`, { waitUntil: 'networkidle' });
  await page.getByRole('heading', { name: 'Akses ditolak', exact: true }).waitFor();
  for (const kind of ['nonadmin', 'admin']) {
    const user = fixture.users.find((entry) => entry.kind === kind);
    await page.goto(`${base}/admin/login`, { waitUntil: 'networkidle' });
    await email.fill(user.email);
    await page.getByLabel('Password', { exact: true }).fill(user.password);
    // Submit from the password field to verify the keyboard path.
    await page.getByLabel('Password', { exact: true }).press('Enter');
    if (kind === 'nonadmin') {
      await page.getByRole('alert').filter({ hasText: 'Akun ini tidak memiliki akses admin.' }).waitFor();
    } else {
      await page.waitForURL(`${base}/admin`);
      await page.getByRole('heading', { name: 'Ringkasan', exact: true }).waitFor();
      await page.getByRole('button', { name: 'Keluar', exact: true }).click();
      await page.waitForURL(`${base}/admin/login`);
    }
  }
  assert.deepEqual(errors, []);
  console.log('PASS: login show/hide password, 320/640/1440px + axe, failed credentials, retained email/cleared password, actual non-admin denial, keyboard admin login and logout.');
} finally { await browser.close(); }
