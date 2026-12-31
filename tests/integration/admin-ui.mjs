import { assertReleaseApi } from '../support/local-target.mjs';
// Read-only UI checks against the disposable local review app.
import assert from 'node:assert/strict';
import { readFileSync, mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { adminDocumentTitle } from '../../src/lib/admin/contracts.ts';

assert.ok(process.env.LOCAL_SUPABASE_FIXTURE);
const fixture = JSON.parse(readFileSync(process.env.LOCAL_SUPABASE_FIXTURE, 'utf8'));
assertReleaseApi(fixture.apiUrl);
const base = process.env.LOCAL_APP_URL ?? 'http://127.0.0.1:3101';
assert.equal(new URL(base).hostname, '127.0.0.1');
const { chromium } = await import(process.env.UI_PLAYWRIGHT_MODULE ? pathToFileURL(resolve(process.env.UI_PLAYWRIGHT_MODULE)).href : 'playwright');
const { default: AxeBuilder } = await import(process.env.UI_AXE_MODULE ? pathToFileURL(resolve(process.env.UI_AXE_MODULE)).href : '@axe-core/playwright');
const browser = await chromium.launch({ channel: process.env.UI_BROWSER_CHANNEL || undefined, headless: true });
const context = await browser.newContext();
const page = await context.newPage();
page.setDefaultNavigationTimeout(120000);
page.setDefaultTimeout(30000);
const user = fixture.users.find((entry) => entry.kind === 'admin');
const errors = [];
page.on('pageerror', (error) => errors.push(error.message));
mkdirSync('artifacts/admin-ui', { recursive: true });
try {
  await page.goto(`${base}/admin/login`, { waitUntil: 'networkidle' });
  await page.getByLabel('Email', { exact: true }).fill(user.email);
  await page.getByLabel('Password', { exact: true }).fill(user.password);
  await page.getByRole('button', { name: 'Masuk', exact: true }).click();
  await page.waitForURL(`${base}/admin`);
  for (const width of [320, 640, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    for (const section of ['divisi', 'pengurus', 'riset', 'dokumentasi']) {
      await page.locator(`nav[aria-label="Menu admin"] a[href="/admin/${section}"]`).click();
      await page.waitForURL(`${base}/admin/${section}`);
      await page.waitForLoadState('networkidle');
      await page.waitForFunction((title) => document.title === title, adminDocumentTitle([section]));
      await page.locator(`nav[aria-label="Menu admin"] a[aria-current=page][href="/admin/${section}"]`).waitFor();
      const active = page.locator('nav[aria-label="Menu admin"] a[aria-current=page]');
      assert.equal(await active.count(), 1);
      assert.equal(await active.getAttribute('href'), `/admin/${section}`);
      const colors = await active.evaluate((node) => {
        const style = getComputedStyle(node);
        return { text: style.color, background: style.backgroundColor };
      });
      assert.notEqual(colors.text, colors.background, 'active navigation label must not disappear into its background');
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
      const editors = page.locator('details.admin-record-editor');
      assert.ok(await editors.count() > 0, 'record editors must be collapsed disclosures');
      assert.equal(await page.locator('details.admin-record-editor[open]').count(), 0);
      const editor = editors.first();
      assert.equal(await editor.getAttribute('open'), null);
      await editor.locator('summary').click();
      const input = editor.locator('input[type=text], input:not([type])').first();
      const original = await input.inputValue();
      await input.fill('Unsaved UI review');
      await editor.locator('summary').click();
      await editor.locator('summary').click();
      assert.equal(await input.inputValue(), 'Unsaved UI review');
      await input.fill(original);
      const expandedAudit = await new AxeBuilder({ page }).include('#admin-main').analyze();
      assert.deepEqual(expandedAudit.violations.map(({ id }) => id), []);
      await editor.locator('summary').click();
      await page.keyboard.press('Tab');
      await active.focus();
      assert.equal(await active.evaluate((node) => node.matches(':focus-visible') && getComputedStyle(node).outlineStyle !== 'none'), true);
      const audit = await new AxeBuilder({ page }).include('#admin-main').include('header').analyze();
      assert.deepEqual(audit.violations.map(({ id, nodes }) => ({ id, count: nodes.length })), []);
      await page.screenshot({ path: `artifacts/admin-ui/${section}-${width}.png`, fullPage: true });
    }
  }
  assert.deepEqual(errors, []);
  console.log('PASS: four-section navigation contrast, focus, 320/640/1440px reflow and axe.');
} finally { await browser.close(); }
