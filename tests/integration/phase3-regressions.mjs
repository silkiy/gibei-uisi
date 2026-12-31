import { assertReleaseApi } from '../support/local-target.mjs';
// Opt-in real local regressions for the three Phase 3 review findings.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { setTimeout as delay } from 'node:timers/promises';
import { createClient } from '@supabase/supabase-js';
import { requireAdmin } from '../../src/lib/admin/auth.ts';
import { mutateContent } from '../../src/lib/admin/editorial-records.ts';
import { mutateDivision } from '../../src/lib/admin/divisions.ts';
import { handleAssetUpload } from '../../src/lib/admin/legacy-asset-upload.ts';
import { handleAssetDelete } from '../../src/lib/admin/asset-upload.ts';
import { openAdminEditors } from './admin-ui-helpers.mjs';

assert.ok(process.env.LOCAL_SUPABASE_FIXTURE);
const fixture = JSON.parse(readFileSync(process.env.LOCAL_SUPABASE_FIXTURE, 'utf8'));
assertReleaseApi(fixture.apiUrl);
const base = process.env.LOCAL_APP_URL ?? 'http://127.0.0.1:3101';
assert.equal(new URL(base).hostname, '127.0.0.1'); assert.equal(new URL(base).protocol, 'http:');
const { chromium } = await import(process.env.UI_PLAYWRIGHT_MODULE ? pathToFileURL(resolve(process.env.UI_PLAYWRIGHT_MODULE)).href : 'playwright');
const browser = await chromium.launch({ channel: process.env.UI_BROWSER_CHANNEL || undefined, headless: true });
const page = await browser.newPage();
page.setDefaultTimeout(15000); page.setDefaultNavigationTimeout(60000);
const user = fixture.users.find((entry) => entry.kind === 'admin');
const admin = createClient(fixture.apiUrl, fixture.publishableKey, { auth: { persistSession: false, autoRefreshToken: false } });
assert.equal((await admin.auth.signInWithPassword({ email: user.email, password: user.password })).error, null);
const assetDeps = { requireAdmin, async createSupabaseServerClient() { return admin; }, revalidatePath() {} };
const deps = { client: admin, authorize: () => requireAdmin(admin), revalidate() {} };
const assets = new Set(), records = [], releases = [], failures = [], errors = [];
page.on('pageerror', (error) => errors.push(error.message));
const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/lWQAAAAASUVORK5CYII=', 'base64');
async function run(name, test) {
  try { await test(); console.log(`PASS: ${name}`); }
  catch (error) { failures.push(name); console.error(`FAIL: ${name}: ${error.message}`); }
}
async function upload(label) {
  const body = new FormData();
  body.set('kind', 'image'); body.set('alt', label); body.set('file', new File([png], 'regression.png', { type: 'image/png' }));
  const response = await handleAssetUpload(new Request(`${base}/api/admin/assets`, { method: 'POST', body }), assetDeps);
  assert.equal(response.status, 201);
  const asset = await response.json(); assets.add(asset.id); return asset.id;
}
async function create(section, input) {
  const table = section === 'divisi' ? 'divisions' : section === 'pengurus' ? 'members' : section === 'riset' ? 'research' : 'documentation';
  const label = section === 'pengurus' ? 'name' : section === 'dokumentasi' ? 'alt' : 'title';
  const result = section === 'divisi' ? await mutateDivision({ operation: 'create', input }, deps) : await mutateContent(section, { operation: 'create', input }, deps);
  assert.equal(result.ok, true, result.message);
  const row = await admin.from(table).select('id').eq(label, input[label]).single();
  assert.equal(row.error, null); records.push([table, row.data.id]); return row.data.id;
}
async function submit(form, section) {
  await Promise.all([page.waitForResponse((response) => response.request().method() === 'POST' && response.url().endsWith(`/admin/${section}`)), form.locator('button[type=submit]').click()]);
  await page.waitForLoadState('networkidle');
  await openAdminEditors(page);
}
const snapshot = (form) => form.evaluate((node) => [...new FormData(node)].map(([key, value]) => [key, String(value)]));
async function rejectedPreserves(form, section) {
  const before = await snapshot(form);
  await submit(form, section);
  await form.getByRole('alert').filter({ hasText: /Periksa|Data sudah berubah/ }).waitFor();
  assert.deepEqual(await snapshot(form), before, 'failed action must retain every submitted field');
}
async function holdAsset(id, method) {
  const held = Promise.withResolvers(), release = Promise.withResolvers(), done = Promise.withResolvers();
  releases.push(release);
  const replacement = method === 'PUT';
  const pattern = replacement ? '**/api/admin/assets/intents/finalize' : `**/api/admin/assets/${id}`;
  const handler = async (route) => {
    if (route.request().method() !== (replacement ? 'POST' : method)) return route.continue();
    try {
      const response = await route.fetch({ timeout: 15000 });
      if (replacement && response.ok()) assert.equal((await response.json()).id,id,'held finalize replaces the expected asset');
      held.resolve(response.status());
      await release.promise;
      await route.fulfill({ response });
    } catch (error) {
      held.reject(error);
    } finally { done.resolve(); }
  };
  await page.route(pattern, handler);
  return { held, release, done, async remove() { release.resolve(); await done.promise; await page.unroute(pattern, handler); } };
}
async function heldStatus(operation) {
  return Promise.race([operation.held.promise, delay(20000).then(() => { throw new Error('Asset request was not intercepted within 20s'); })]);
}
try {
  await page.goto(`${base}/admin/login`, { waitUntil: 'networkidle' });
  await page.getByLabel('Email', { exact: true }).fill(user.email);
  await page.getByLabel('Password', { exact: true }).fill(user.password);
  await page.getByRole('button', { name: 'Masuk', exact: true }).click(); await page.waitForURL(`${base}/admin`);
  const a = await upload('Regression asset A'), b = await upload('Regression asset B');
  const cases = (process.env.P3_FIX_CASES ?? 'forms,selection,layout').split(',');
  if (cases.includes('forms')) {
    await run('division validation preserves title/description/icon/status/order/highlight', async () => {
      await page.goto(`${base}/admin/divisi`, { waitUntil: 'networkidle' });
      await openAdminEditors(page);
      const form = page.getByRole('form', { name: 'Tambah divisi', exact: true });
      await form.getByLabel('Nama divisi', { exact: true }).fill('Unsaved division');
      await form.getByLabel('Deskripsi', { exact: true }).fill('<b>invalid</b>');
      await form.getByLabel('Ikon', { exact: true }).selectOption('wallet');
      await form.getByLabel('Status', { exact: true }).selectOption('published');
      await form.getByLabel('Urutan', { exact: true }).fill('37');
      await form.getByLabel('Sorot kartu divisi', { exact: true }).check();
      await rejectedPreserves(form, 'divisi');
    });
    for (const section of ['pengurus', 'riset', 'dokumentasi']) await run(`${section} validation preserves editable fields and asset choice`, async () => {
      await page.goto(`${base}/admin/${section}`, { waitUntil: 'networkidle' });
      await openAdminEditors(page);
      const add = page.getByRole('region', { name: 'Tambah konten', exact: true });
      if (section === 'pengurus') {
        await add.getByLabel('Nama pengurus', { exact: true }).fill('Unsaved member');
        await add.getByLabel('Jabatan', { exact: true }).fill('<b>invalid</b>');
        await add.getByLabel('Foto pengurus', { exact: true }).selectOption(a);
      } else if (section === 'riset') {
        for (const [label, value] of [['Kategori', 'Unsaved category'], ['Tanggal sumber', '2026-12-15'], ['Judul riset', 'Unsaved research'], ['Deskripsi', 'Unsaved description'], ['Penulis', 'Unsaved author'], ['Label tombol', 'Read draft'], ['Tautan HTTPS (opsional)', 'http://example.com/invalid']]) await add.getByLabel(label, { exact: true }).fill(value);
        await add.getByLabel('Sampul riset', { exact: true }).selectOption(a);
      } else {
        await add.getByLabel('Alt gambar dokumentasi', { exact: true }).fill('Unsaved documentation');
        await add.getByLabel('Caption (opsional)', { exact: true }).fill('<b>invalid</b>');
        await add.getByLabel('Gambar dokumentasi', { exact: true }).selectOption(a);
      }
      const form = add.getByRole('form', { name: `Tambah ${section}`, exact: true });
      await form.getByLabel('Status', { exact: true }).selectOption('published'); await form.getByLabel('Urutan', { exact: true }).fill('38');
      await rejectedPreserves(form, section);
    });
    await run('stale edit retains user changes; successful create resets only its new form', async () => {
      const name = `Stale review ${crypto.randomUUID()}`;
      const id = await create('pengurus', { name, role: 'Original', photo_asset_id: null, status: 'draft', sort_order: 10 });
      await page.goto(`${base}/admin/pengurus`, { waitUntil: 'networkidle' });
      await openAdminEditors(page);
      const form = page.getByRole('form', { name: `Edit ${name}`, exact: true });
      await form.getByLabel('Nama pengurus', { exact: true }).fill('Unsaved stale name');
      await form.getByLabel('Jabatan', { exact: true }).fill('Unsaved stale role');
      assert.equal((await admin.from('members').update({ role: 'New server version' }).eq('id', id)).error, null);
      await rejectedPreserves(form, 'pengurus');
      assert.equal((await admin.from('members').select('role').eq('id', id).single()).data.role, 'New server version');
      await page.goto(`${base}/admin/divisi`, { waitUntil: 'networkidle' });
      await openAdminEditors(page);
      const add = page.getByRole('form', { name: 'Tambah divisi', exact: true }), title = `Success reset ${crypto.randomUUID()}`;
      await add.getByLabel('Nama divisi', { exact: true }).fill(title); await add.getByLabel('Deskripsi', { exact: true }).fill('Valid description.');
      await submit(add, 'divisi');
      await page.getByRole('region', { name: title, exact: true }).waitFor();
      const row = await admin.from('divisions').select('id').eq('title', title).single();
      assert.equal(row.error, null); records.push(['divisions', row.data.id]);
      assert.equal(await add.getByLabel('Nama divisi', { exact: true }).inputValue(), '');
      assert.equal(await add.getByLabel('Deskripsi', { exact: true }).inputValue(), '');
    });
  }
  if (cases.includes('selection')) await run('late replacement/deletion cannot override a newer selected asset', async () => {
    const name = `Asset race ${crypto.randomUUID()}`;
    const id = await create('pengurus', { name, role: 'Example', photo_asset_id: a, status: 'draft', sort_order: 999 });
    await page.goto(`${base}/admin/pengurus`, { waitUntil: 'networkidle' });
    await openAdminEditors(page);
    const row = page.getByRole('region', { name, exact: true }), selector = row.getByLabel('Foto pengurus', { exact: true });
    const widget = () => row.getByRole('region', { name: /^Unggah \/ ganti foto pengurus/ });
    const replace = await holdAsset(a, 'PUT');
    await widget().locator('input[type=file]').setInputFiles({ name: 'replacement.png', mimeType: 'image/png', buffer: png });
    await widget().locator('button[type=submit]').click();
    assert.equal(await heldStatus(replace), 200);
    await selector.selectOption(b);
    replace.release.resolve(); await replace.remove(); await page.waitForLoadState('networkidle');
    assert.equal(await selector.inputValue(), b, 'late A replacement must not undo selection B');
    const edit = row.getByRole('form', { name: `Edit ${name}`, exact: true });
    await submit(edit, 'pengurus');
    assert.equal((await admin.from('members').select('photo_asset_id').eq('id', id).single()).data.photo_asset_id, b);
    await page.goto(`${base}/admin/pengurus`, { waitUntil: 'networkidle' });
    await openAdminEditors(page);
    await selector.selectOption(a);
    assert.equal(await selector.inputValue(), a);
    const deletion = await holdAsset(a, 'DELETE');
    const deleteRequest = page.waitForRequest((request) => request.method() === 'DELETE', { timeout: 10000 });
    await widget().getByRole('button', { name: 'Hapus aset', exact: true }).click();
    await widget().getByRole('button', { name: 'Hapus permanen', exact: true }).click();
    assert.equal(new URL((await deleteRequest).url()).pathname, `/api/admin/assets/${a}`);
    assert.equal(await heldStatus(deletion), 200); assets.delete(a);
    await selector.selectOption(b);
    deletion.release.resolve(); await deletion.remove(); await page.waitForLoadState('networkidle');
    assert.equal(await selector.inputValue(), b, 'late A deletion must not clear selection B');
    assert.equal(await edit.locator('input[name=photo_asset_id]').inputValue(), b);
  });
  if (cases.includes('layout')) await run('maximum-length unbroken text fits all four public sections', async () => {
    const prefix = crypto.randomUUID().replaceAll('-', ''), text = (length, character) => prefix + character.repeat(length - prefix.length);
    const baseInput = { status: 'published', sort_order: 0 };
    await create('divisi', { ...baseInput, title: text(160, 'A'), description: text(2000, 'B'), icon: 'users', highlight: false });
    await create('pengurus', { ...baseInput, name: text(255, 'C'), role: text(255, 'D'), photo_asset_id: null });
    await create('riset', { ...baseInput, category: text(120, 'E'), date: '2026-12-15', title: text(500, 'F'), description: text(4000, 'G'), author: text(255, 'H'), action_label: text(120, 'I'), link_url: 'https://example.com/research', file_asset_id: null, cover_asset_id: null });
    await create('dokumentasi', { ...baseInput, image_asset_id: b, image_path: null, alt: text(500, 'J'), caption: text(1000, 'K') });
    const visitor = await browser.newPage();
    await visitor.goto(base, { waitUntil: 'networkidle' });
    for (const width of [320, 375, 640, 1440]) {
      await visitor.setViewportSize({ width, height: 900 });
      assert.equal(await visitor.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, `valid long content must fit viewport ${width}`);
      for (const selector of ['.division-card h3', '.division-card > p', '.member-info h3', '.member-info p', '.publication-card h3', '.publication-card > p', '.publication-footer a', '#kegiatan figcaption']) {
        assert.equal(await visitor.locator(selector).evaluateAll((nodes) => nodes.every((node) => node.scrollWidth <= node.clientWidth + 1)), true, `${selector} must wrap without clipping at ${width}`);
      }
    }
  });
  assert.deepEqual(errors, []);
} finally {
  for (const release of releases) release.resolve();
  await browser.close();
  for (const [table, id] of records.reverse()) assert.equal((await admin.from(table).delete().eq('id', id)).error, null);
  for (const id of assets) assert.equal((await handleAssetDelete(new Request(`${base}/api/admin/assets`, { method: 'DELETE' }), id, assetDeps)).status, 200);
  await admin.auth.signOut({ scope: 'local' });
}
assert.deepEqual(failures, [], 'review regressions must all pass');
