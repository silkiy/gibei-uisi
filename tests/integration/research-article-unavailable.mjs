import { assertReleaseApi } from '../support/local-target.mjs';
// Explicit opt-in: temporarily stops ONLY the disposable local stack, then
// restores it in finally. Never resets data or targets a hosted project.
import assert from 'node:assert/strict';
import { readFileSync, openSync, closeSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { spawnSync } from 'node:child_process';

assert.equal(process.env.ALLOW_LOCAL_SUPABASE_STOP, '1', 'Explicit local downtime approval required');
const f = JSON.parse(readFileSync(process.env.LOCAL_SUPABASE_FIXTURE, 'utf8'));
assertReleaseApi(f.apiUrl);
const base = process.env.LOCAL_APP_URL ?? 'http://127.0.0.1:3102';
assert.equal(new URL(base).hostname, '127.0.0.1');
const cli = resolve('.tools/supabase-cli-3.6.0/supabase.exe');
const env = { ...process.env, SUPABASE_TELEMETRY_DISABLED: '1' }; delete env.SUPABASE_ACCESS_TOKEN;
const log = openSync('.tools/supabase-phase2-local/article-unavailable-private.log', 'a');
function stack(command) {
  const result = spawnSync(cli, [command, '--workdir', resolve('.tools/supabase-phase2-local'), '--network-id', 'gibei-phase2-local'], { env, stdio: ['ignore', log, log], timeout: 180000 });
  assert.equal(result.status, 0, `Local ${command} failed; see ignored private log`);
}
const { chromium } = await import(process.env.UI_PLAYWRIGHT_MODULE ? pathToFileURL(resolve(process.env.UI_PLAYWRIGHT_MODULE)).href : 'playwright');
const browser = await chromium.launch({ channel: process.env.UI_BROWSER_CHANNEL || undefined, headless: true });
let needsRestore = false;
try {
  const page = await browser.newPage(); page.setDefaultNavigationTimeout(90000); page.setDefaultTimeout(30000);
  await page.goto(`${base}/publikasi/res-1`, { waitUntil: 'networkidle' });
  const title = await page.locator('h1').textContent();
  needsRestore = true; stack('stop');
  await page.reload({ waitUntil: 'networkidle' });
  await page.getByRole('heading', { name: 'Publikasi belum dapat dimuat', exact: true }).waitFor();
  assert.equal(await page.locator('main').evaluate((node) => getComputedStyle(node).backgroundColor), 'rgb(243, 246, 248)');
  assert.equal((await page.locator('body').textContent()).includes(title), false, 'source failure must not resurrect the last article or static examples');
  await page.getByRole('button', { name: 'Coba lagi', exact: true }).waitFor();
  const fallback = spawnSync(process.execPath, ['tests/integration/editorial-fallback.mjs'], { env: { ...process.env, LOCAL_APP_URL: base }, stdio: 'inherit', timeout: 90000 });
  assert.equal(fallback.status, 0);
  stack('start'); needsRestore = false;
  await page.getByRole('button', { name: 'Coba lagi', exact: true }).click();
  await page.getByRole('heading', { name: title, exact: true }).waitFor();
  console.log('PASS: actual local source outage produces safe article error (not 404/fabricated content), homepage fallback stays disabled, and retry recovers after local stack restart.');
} finally {
  try { if (needsRestore) stack('start'); } finally { closeSync(log); await browser.close(); }
}
