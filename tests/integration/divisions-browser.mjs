import { assertReleaseApi } from '../support/local-target.mjs';
// Requires the disposable local Next app and LOCAL_SUPABASE_FIXTURE.
import assert from 'node:assert/strict';
import { readFileSync, mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { createClient } from '@supabase/supabase-js';
import { createServerClient } from '@supabase/ssr';
import { seedDivisions } from '../../src/lib/admin/seed.ts';
import { openAdminEditors } from './admin-ui-helpers.mjs';

assert.ok(process.env.LOCAL_SUPABASE_FIXTURE);
const fixture = JSON.parse(readFileSync(process.env.LOCAL_SUPABASE_FIXTURE, 'utf8'));
assertReleaseApi(fixture.apiUrl);
const base = process.env.LOCAL_APP_URL ?? 'http://127.0.0.1:3101';
assert.equal(new URL(base).hostname, '127.0.0.1');
const { chromium } = await import(process.env.UI_PLAYWRIGHT_MODULE
  ? pathToFileURL(resolve(process.env.UI_PLAYWRIGHT_MODULE)).href : 'playwright');
const { default: AxeBuilder } = await import(process.env.UI_AXE_MODULE
  ? pathToFileURL(resolve(process.env.UI_AXE_MODULE)).href : '@axe-core/playwright');
const browser = await chromium.launch({ channel: process.env.UI_BROWSER_CHANNEL || undefined, headless: true });
const adminUser = fixture.users.find((user) => user.kind === 'admin');
const admin = createClient(fixture.apiUrl, fixture.publishableKey, { auth: { persistSession: false, autoRefreshToken: false } });
assert.equal((await admin.auth.signInWithPassword({ email: adminUser.email, password: adminUser.password })).error, null);
const title = `Contoh browser ${crypto.randomUUID()}`;
const errors = [];
let publishedIds = [];
const context = await browser.newContext();
const page = await context.newPage();
page.setDefaultTimeout(15000);
page.setDefaultNavigationTimeout(60000); // Next dev cold-compiles protected routes.
page.on('pageerror', (error) => errors.push(error.message));
const publicContext = await browser.newContext();
const publicPage = await publicContext.newPage();
const cards = () => publicPage.locator('#divisi .division-card');
const row = () => page.getByRole('region', { name: title, exact: true });
async function submit(button) {
  const [response] = await Promise.all([
    page.waitForResponse((response) => response.request().method() === 'POST' && response.url().includes('/admin/divisi')),
    button.click(),
  ]);
  await page.waitForLoadState('networkidle');
  await openAdminEditors(page);
  return response.request();
}
try {
  await publicPage.goto(`${base}/`, { waitUntil: 'networkidle' });
  assert.deepEqual(await cards().locator('h3').allTextContents(), seedDivisions.map((division) => division.title));
  assert.deepEqual(await cards().locator('p').allTextContents(), seedDivisions.map((division) => division.description));
  assert.deepEqual(await publicPage.locator('#divisi .division-highlight h3').allTextContents(), ['Strategy']);
  const baseline = await publicPage.locator('#divisi').evaluate((node) => node.outerHTML);
  await page.goto(`${base}/admin/divisi`, { waitUntil: 'networkidle' });
  assert.equal(await page.getByRole('heading', { name: 'Akses ditolak' }).count(), 1);
  await page.goto(`${base}/admin/login`, { waitUntil: 'networkidle' });
  await page.getByLabel('Email', { exact: true }).fill(adminUser.email);
  await page.getByLabel('Password', { exact: true }).fill(adminUser.password);
  await page.getByRole('button', { name: 'Masuk', exact: true }).click();
  await page.waitForURL(`${base}/admin`);
  await page.getByRole('link', { name: 'Divisi', exact: true }).click();
  await page.getByRole('heading', { name: 'Tambah divisi', exact: true }).waitFor();
  await openAdminEditors(page);
  const form = page.getByRole('form', { name: 'Tambah divisi', exact: true });
  await form.getByLabel('Nama divisi', { exact: true }).fill(title);
  await form.getByLabel('Deskripsi', { exact: true }).fill('Contoh deskripsi browser lokal.');
  await form.getByLabel('Urutan', { exact: true }).fill('0');
  const createRequest = await submit(form.getByRole('button', { name: 'Tambah divisi', exact: true }));
  await row().waitFor();
  await openAdminEditors(page);
  assert.equal(await page.getByRole('status').filter({ hasText: 'Divisi tersimpan.' }).count(), 1);
  // Replay the real action payload, not just the pure mutation helper.
  const actionHeaders = {
    'next-action': await createRequest.headerValue('next-action'),
    'content-type': await createRequest.headerValue('content-type'),
    accept: 'text/x-component', origin: base,
  };
  const body = createRequest.postDataBuffer();
  const anonymousReplay = await fetch(`${base}/admin/divisi`, { method: 'POST', headers: actionHeaders, body });
  assert.match(await anonymousReplay.text(), /Akses ditolak/);
  const jar = new Map();
  const nonadmin = createServerClient(fixture.apiUrl, fixture.publishableKey, { cookies: {
    getAll: () => [...jar].map(([name, value]) => ({ name, value })),
    setAll: (cookies) => { for (const { name, value } of cookies) jar.set(name, value); },
  } });
  try {
    const user = fixture.users.find((entry) => entry.kind === 'nonadmin');
    assert.equal((await nonadmin.auth.signInWithPassword({ email: user.email, password: user.password })).error, null);
    const cookie = [...jar].map(([name, value]) => `${name}=${value}`).join('; ');
    const denied = await fetch(`${base}/admin/divisi`, { method: 'POST', headers: { ...actionHeaders, cookie }, body });
    assert.match(await denied.text(), /Akses ditolak/);
  } finally { await nonadmin.auth.signOut({ scope: 'local' }); }
  const crossOrigin = await page.request.post(`${base}/admin/divisi`, {
    headers: { ...actionHeaders, origin: 'https://evil.example' }, data: body,
  });
  assert.ok(crossOrigin.status() >= 400, 'framework rejects cross-origin Server Action');
  assert.equal((await admin.from('divisions').select('id').eq('title', title)).data.length, 1, 'replayed denied requests do not write');
  await publicPage.reload({ waitUntil: 'networkidle' });
  assert.equal(await cards().filter({ hasText: title }).count(), 0, 'draft never rendered');

  await openAdminEditors(page);
  const edit = row().getByRole('form', { name: `Edit ${title}`, exact: true });
  await edit.getByLabel('Status', { exact: true }).selectOption('published');
  await edit.getByLabel('Sorot kartu divisi', { exact: true }).check();
  await submit(edit.getByRole('button', { name: 'Simpan perubahan', exact: true }));
  await publicPage.reload({ waitUntil: 'networkidle' });
  assert.equal(await cards().first().locator('h3').textContent(), title);
  assert.match(await cards().first().getAttribute('class'), /division-highlight/);

  await edit.getByLabel('Deskripsi', { exact: true }).fill('<script>unsafe</script>');
  await submit(edit.getByRole('button', { name: 'Simpan perubahan', exact: true }));
  await edit.getByRole('alert').filter({ hasText: 'Periksa' }).waitFor();
  assert.equal((await admin.from('divisions').select('description').eq('title', title).single()).data.description, 'Contoh deskripsi browser lokal.');
  await edit.getByLabel('Deskripsi', { exact: true }).fill('Deskripsi diperbarui.');
  await edit.getByLabel('Urutan', { exact: true }).fill('999');
  await submit(edit.getByRole('button', { name: 'Simpan perubahan', exact: true }));
  await publicPage.reload({ waitUntil: 'networkidle' });
  assert.equal(await cards().last().locator('h3').textContent(), title);
  assert.equal(await cards().last().locator('p').textContent(), 'Deskripsi diperbarui.');

  for (const width of [320, 640, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, `no horizontal scroll at ${width}px`);
    assert.deepEqual((await new AxeBuilder({ page }).analyze()).violations, []);
  }
  await page.setViewportSize({ width: 1280, height: 900 });
  await row().getByRole('button', { name: 'Hapus divisi', exact: true }).click();
  assert.equal(await row().getByRole('button', { name: 'Batal', exact: true }).evaluate((node) => node === document.activeElement), true);
  await page.keyboard.press('Enter');
  assert.equal(await row().getByRole('button', { name: 'Ya, hapus divisi', exact: true }).count(), 0);
  await row().getByRole('button', { name: 'Hapus divisi', exact: true }).click();
  await submit(row().getByRole('button', { name: 'Ya, hapus divisi', exact: true }));
  await row().waitFor({ state: 'detached' });
  assert.equal(await row().count(), 0);
  await page.getByRole('status').filter({ hasText: 'Divisi dihapus.' }).waitFor();
  await publicPage.reload({ waitUntil: 'networkidle' });
  assert.equal(await publicPage.locator('#divisi').evaluate((node) => node.outerHTML), baseline, 'CRUD returns to exact original section markup');

  // Successful empty publication must not resurrect fallback cards.
  publishedIds = (await admin.from('divisions').select('id').eq('status', 'published')).data.map((entry) => entry.id);
  assert.equal((await admin.from('divisions').update({ status: 'draft' }).in('id', publishedIds)).error, null);
  await publicPage.reload({ waitUntil: 'networkidle' });
  assert.equal(await cards().count(), 0);
  assert.equal(await publicPage.getByRole('heading', { name: 'Divisi', exact: true }).count(), 1);
  assert.deepEqual(errors, []);
  mkdirSync('artifacts/divisions', { recursive: true });
  await page.screenshot({ path: 'artifacts/divisions/admin-desktop.png', fullPage: true });
  console.log('PASS: real browser admin login/CRUD/publish/order/validation/confirmation; actual Server Action replay denies anonymous/non-admin/cross-origin; 320/640/1440px + axe; public no-change, no-draft-leak, and intentional empty.');
} finally {
  await admin.from('divisions').delete().eq('title', title);
  if (publishedIds.length) await admin.from('divisions').update({ status: 'published' }).in('id', publishedIds);
  await admin.auth.signOut({ scope: 'local' });
  await browser.close();
}
