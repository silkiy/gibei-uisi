// Read-only local checks for visitor-facing 404 and protected access denial.
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const base = process.env.LOCAL_APP_URL ?? 'http://127.0.0.1:3101';
assert.equal(new URL(base).hostname, '127.0.0.1');
const { chromium } = await import(process.env.UI_PLAYWRIGHT_MODULE ? pathToFileURL(resolve(process.env.UI_PLAYWRIGHT_MODULE)).href : 'playwright');
const { default: AxeBuilder } = await import(process.env.UI_AXE_MODULE ? pathToFileURL(resolve(process.env.UI_AXE_MODULE)).href : '@axe-core/playwright');
const browser = await chromium.launch({ channel: process.env.UI_BROWSER_CHANNEL || undefined, headless: true });
const context = await browser.newContext();
const page = await context.newPage();
page.setDefaultNavigationTimeout(90000);
page.setDefaultTimeout(15000);
mkdirSync('artifacts/admin-ui', { recursive: true });
try {
  for (const width of [320, 640, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    const response = await page.goto(`${base}/missing-review-page`, { waitUntil: 'networkidle' });
    assert.equal(response.status(), 404);
    await page.getByRole('heading', { name: 'Halaman tidak ditemukan', exact: true }).waitFor();
    assert.equal(await page.locator('main').evaluate((node) => getComputedStyle(node).backgroundColor), 'rgb(243, 246, 248)', '404 styling must load on a direct visit');
    assert.equal(await page.getByRole('link', { name: 'Kembali ke beranda', exact: true }).getAttribute('href'), '/');
    assert.equal(await page.locator('a[href^="/admin"]').count(), 0, 'public 404 must not advertise admin access');
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
    assert.deepEqual((await new AxeBuilder({ page }).analyze()).violations.map(({ id }) => id), []);
    await page.screenshot({ path: `artifacts/admin-ui/not-found-${width}.png`, fullPage: true });
    for (const route of ['/admin', '/admin/divisi', '/admin/pengurus', '/admin/riset', '/admin/dokumentasi']) {
      await page.goto(`${base}${route}`, { waitUntil: 'networkidle' });
      await page.getByRole('heading', { name: 'Akses ditolak', exact: true }).waitFor();
      assert.equal(await page.getByRole('link', { name: 'Masuk ke admin', exact: true }).getAttribute('href'), '/admin/login');
      assert.equal(await page.getByText('Admin access denied.', { exact: true }).count(), 0);
      assert.equal(await page.locator('nav[aria-label="Menu admin"]').count(), 0);
    }
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
    assert.deepEqual((await new AxeBuilder({ page }).analyze()).violations.map(({ id }) => id), []);
    await page.screenshot({ path: `artifacts/admin-ui/access-denied-${width}.png`, fullPage: true });
    const login = page.getByRole('link', { name: 'Masuk ke admin', exact: true });
    await page.keyboard.press('Tab'); await login.focus();
    assert.equal(await login.evaluate((node) => node.matches(':focus-visible')), true);
    const loginDocument = page.waitForResponse((response) => response.request().resourceType() === 'document' &&
      new URL(response.url()).pathname === '/admin/login', { timeout: 10000 });
    await login.press('Enter'); await page.waitForURL(`${base}/admin/login`);
    const loginResponse = await loginDocument;
    assert.match(loginResponse.headers()['content-security-policy'] ?? '', /nonce-/,
      'Login recovery must load a fresh document with its own CSP');
    await page.getByLabel('Email', { exact: true }).waitFor();
  }
  console.log('PASS: localized 404 status, no public admin link, five protected routes denied, working login recovery link, keyboard, 320/640/1440px and axe.');
} finally { await browser.close(); }
