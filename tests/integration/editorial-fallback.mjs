import { releaseApiUrl } from '../support/local-target.mjs';
// Run only after stopping the disposable local API, while its local Next app remains up.
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { seedDivisions, seedMembers, seedResearch, seedDocumentation } from '../../src/lib/admin/seed.ts';
const base = process.env.LOCAL_APP_URL ?? 'http://127.0.0.1:3101';
assert.equal(new URL(base).hostname, '127.0.0.1');
assert.equal(new URL(base).protocol, 'http:');
await assert.rejects(fetch(`${releaseApiUrl()}/rest/v1/`, { signal: AbortSignal.timeout(1000) }), 'stop the disposable API before this test');
const { chromium } = await import(process.env.UI_PLAYWRIGHT_MODULE ? pathToFileURL(resolve(process.env.UI_PLAYWRIGHT_MODULE)).href : 'playwright');
const browser = await chromium.launch({ channel: process.env.UI_BROWSER_CHANNEL || undefined, headless: true });
try {
  const page = await browser.newPage();
  const response = await page.goto(`${base}/`, { waitUntil: 'networkidle', timeout: 30000 });
  assert.equal(response.status(), 200);
  assert.deepEqual(await page.locator('.division-card h3').allTextContents(), seedDivisions.map((row) => row.title));
  assert.deepEqual(await page.locator('.member-card h3').allTextContents(), seedMembers.map((row) => row.name));
  assert.deepEqual(await page.locator('.publication-card h3').allTextContents(), seedResearch.map((row) => row.title));
  assert.deepEqual(await page.locator('#kegiatan figure img').evaluateAll((images) => images.map((image) => image.alt)), seedDocumentation.map((row) => row.alt));
  assert.equal(await page.locator('.member-photo-label').count(), 4);
  assert.equal(await page.locator('.publication-footer button:disabled').count(), 3);
  assert.equal(await page.locator('#kegiatan .event-card').count(), 0);
  assert.match(await page.locator('#disclaimer').textContent(), /bukan\s+merupakan anjuran transaksi investasi/);
  console.log('PASS: local API unavailable; production home stays 200 with original 8/4/3/2 examples, illustration labels, disabled CTA and static disclaimer.');
} finally { await browser.close(); }
