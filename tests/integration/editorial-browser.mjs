import { assertReleaseApi } from '../support/local-target.mjs';
// Local browser regression; never run with a hosted Supabase configuration.
import assert from 'node:assert/strict';
import { readFileSync, mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { createClient } from '@supabase/supabase-js';
import { createServerClient } from '@supabase/ssr';
import { CONTENT_TABLES } from '../../src/lib/admin/editorial-validation.ts';
import { handleAssetDelete } from '../../src/lib/admin/asset-upload.ts';
import { requireAdmin } from '../../src/lib/admin/auth.ts';
import { seedMembers, seedResearch, seedDocumentation } from '../../src/lib/admin/seed.ts';
import { openAdminEditors } from './admin-ui-helpers.mjs';

assert.ok(process.env.LOCAL_SUPABASE_FIXTURE);
const fixture = JSON.parse(readFileSync(process.env.LOCAL_SUPABASE_FIXTURE, 'utf8'));
assertReleaseApi(fixture.apiUrl);
const base = process.env.LOCAL_APP_URL ?? 'http://127.0.0.1:3101';
assert.equal(new URL(base).hostname, '127.0.0.1');
const { chromium } = await import(process.env.UI_PLAYWRIGHT_MODULE ? pathToFileURL(resolve(process.env.UI_PLAYWRIGHT_MODULE)).href : 'playwright');
const { default: AxeBuilder } = await import(process.env.UI_AXE_MODULE ? pathToFileURL(resolve(process.env.UI_AXE_MODULE)).href : '@axe-core/playwright');
const browser = await chromium.launch({ channel: process.env.UI_BROWSER_CHANNEL || undefined, headless: true });
const context = await browser.newContext(), publicContext = await browser.newContext();
const page = await context.newPage(), visitor = await publicContext.newPage();
page.setDefaultTimeout(20000); page.setDefaultNavigationTimeout(60000);
visitor.setDefaultNavigationTimeout(60000);
const errors = []; page.on('pageerror', (error) => errors.push(error.message)); visitor.on('pageerror', (error) => errors.push(error.message));
page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()); });
visitor.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()); });
const user = fixture.users.find((entry) => entry.kind === 'admin');
const admin = createClient(fixture.apiUrl, fixture.publishableKey, { auth: { persistSession: false, autoRefreshToken: false } });
assert.equal((await admin.auth.signInWithPassword({ email: user.email, password: user.password })).error, null);
const assetIds = new Set(), created = [], publications = new Map();
const deps = { requireAdmin, async createSupabaseServerClient() { return admin; }, revalidatePath() {} };
const jar = new Map();
const nonadmin = createServerClient(fixture.apiUrl, fixture.publishableKey, { cookies: {
  getAll: () => [...jar].map(([name, value]) => ({ name, value })),
  setAll: (cookies) => { for (const { name, value } of cookies) jar.set(name, value); },
} });
const nonadminUser = fixture.users.find((entry) => entry.kind === 'nonadmin');
assert.equal((await nonadmin.auth.signInWithPassword({ email: nonadminUser.email, password: nonadminUser.password })).error, null);
const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/lWQAAAAASUVORK5CYII=', 'base64');
async function submit(button, route) {
  const [response] = await Promise.all([page.waitForResponse((response) => response.request().method() === 'POST' && response.url().includes(`/admin/${route}`)), button.click()]);
  await page.waitForLoadState('networkidle');
  await openAdminEditors(page);
  return response.request();
}
async function verifyActionDenial(request, section) {
  const headers = { 'next-action': await request.headerValue('next-action'), 'content-type': await request.headerValue('content-type'), accept: 'text/x-component', origin: base };
  const body = request.postDataBuffer();
  const cookie = [...jar].map(([name, value]) => `${name}=${value}`).join('; ');
  for (const extra of [{}, { cookie }]) {
    const response = await fetch(`${base}/admin/${section}`, { method: 'POST', headers: { ...headers, ...extra }, body });
    assert.match(await response.text(), /Akses ditolak/);
  }
  const cross = await page.request.post(`${base}/admin/${section}`, { headers: { ...headers, origin: 'https://evil.example' }, data: body });
  assert.ok(cross.status() >= 400, 'cross-origin Server Action denied');
}
async function upload(scope, label, bytes = png, name = 'photo.png', mimeType = 'image/png') {
  const widget = scope.getByRole('region', { name: new RegExp(`^Unggah / ganti ${label.toLowerCase()} —`) });
  await widget.locator('input[type=file]').setInputFiles({ name, mimeType, buffer: bytes });
  await widget.getByLabel('Alt text wajib', { exact: true }).fill(`Alt ${label}`);
  const [response] = await Promise.all([
    page.waitForResponse((response) => new URL(response.url()).pathname === '/api/admin/assets/intents/finalize' && response.request().method() === 'POST'),
    widget.locator('button[type=submit]').click(),
  ]);
  const body = await response.json();
  assert.ok(response.ok(), JSON.stringify(body)); assetIds.add(body.id);
  await page.waitForFunction(({ label, id }) => [...document.querySelectorAll('label')].some((node) => node.textContent === label && document.getElementById(node.htmlFor)?.value === id), { label, id: body.id });
  return body.id;
}
async function publicReload() { await visitor.goto(`${base}/`, { waitUntil: 'networkidle' }); }
try {
  await page.goto(`${base}/admin/login`, { waitUntil: 'networkidle' });
  await page.getByLabel('Email', { exact: true }).fill(user.email);
  await page.getByLabel('Password', { exact: true }).fill(user.password);
  await page.getByRole('button', { name: 'Masuk', exact: true }).click();
  await page.waitForURL(`${base}/admin`);
  const sections = (process.env.P3_SECTIONS ?? 'pengurus,riset,dokumentasi').split(',');
  for (const section of sections) {
    assert.ok(['pengurus', 'riset', 'dokumentasi'].includes(section));
    const table = CONTENT_TABLES[section], title = `Contoh ${section} ${crypto.randomUUID()}`;
    const anchor = section === 'pengurus' ? '#pengurus' : section === 'riset' ? '#publikasi' : '#kegiatan';
    await publicReload();
    if (section === 'pengurus') {
      assert.deepEqual(await visitor.locator('.member-card h3').allTextContents(), seedMembers.map((member) => member.name));
      assert.equal(await visitor.locator('.member-photo-label').count(), 4);
      const example = seedMembers[0];
      try {
        assert.equal((await admin.from(table).update({ name: 'Pengurus terbit dari editor' }).eq('id', example.id)).error, null);
        await publicReload();
        assert.equal(await visitor.locator('.member-card').getByText('Pengurus terbit dari editor', { exact: true }).count(), 1);
        assert.equal(await visitor.locator('#members-note').count(), 0,
          'Editing a seeded profile must remove the example label even when its ID is unchanged');
      } finally {
        assert.equal((await admin.from(table).update({ name: example.name }).eq('id', example.id)).error, null);
        await publicReload();
      }
    } else if (section === 'riset') {
      assert.deepEqual(await visitor.locator('.publication-card h3').allTextContents(), seedResearch.map((research) => research.title));
      assert.deepEqual(await visitor.locator('.publication-meta time').allTextContents(), ['28 Okt 2026', '24 Okt 2026', '19 Okt 2026']);
      assert.equal(await visitor.locator('.publication-footer a[href^="/publikasi/"]').count(), 3);
    } else {
      assert.deepEqual(await visitor.locator('#kegiatan figure img').evaluateAll((images) => images.map((image) => image.alt)), seedDocumentation.map((documentation) => documentation.alt));
      assert.equal(await visitor.locator('#kegiatan figure img[data-nimg=fill].object-cover').count(), 2);
      assert.equal(await visitor.locator('#kegiatan figure figcaption').count(), 0);
    }
    const baseline = await visitor.locator(anchor).evaluate((node) => node.outerHTML);
    await page.goto(`${base}/admin/${section}`, { waitUntil: 'networkidle' });
    await openAdminEditors(page);
    const add = page.getByRole('region', { name: 'Tambah konten', exact: true });
    const row = () => page.getByRole('region', { name: title, exact: true });
    if (section === 'pengurus') {
      await add.getByLabel('Nama pengurus', { exact: true }).fill(title);
      await add.getByLabel('Jabatan', { exact: true }).fill('Ketua contoh');
      await upload(add, 'Foto pengurus');
    } else if (section === 'riset') {
      await add.getByLabel('Kategori', { exact: true }).fill('Kajian contoh');
      await add.getByLabel('Tanggal sumber', { exact: true }).fill('2026-12-15');
      await add.getByLabel('Judul riset', { exact: true }).fill(title);
      await add.getByLabel('Deskripsi', { exact: true }).fill('Kajian lokal untuk pengujian.');
      await add.getByLabel('Penulis', { exact: true }).fill('Tim contoh');
      await add.getByLabel('Label tombol', { exact: true }).fill('Unduh riset contoh');
      await upload(add, 'File riset', Buffer.from('%PDF-1.4\noriginal\n%%EOF\n'), 'research.pdf', 'application/pdf');
      await upload(add, 'Sampul riset');
    } else {
      await add.getByLabel('Alt gambar dokumentasi', { exact: true }).fill(title);
      await add.getByLabel('Caption (opsional)', { exact: true }).fill('Caption contoh lokal.');
      await upload(add, 'Gambar dokumentasi');
    }
    await add.getByLabel('Urutan', { exact: true }).fill('0');
    const createRequest = await submit(add.getByRole('button', { name: 'Tambah konten', exact: true }), section);
    await row().waitFor();
    await openAdminEditors(page);
    const label = section === 'pengurus' ? 'name' : section === 'riset' ? 'title' : 'alt';
    const entry = await admin.from(table).select('id').eq(label, title).single();
    assert.equal(entry.error, null); created.push([table, entry.data.id]);
    await verifyActionDenial(createRequest, section);
    assert.equal((await admin.from(table).select('id').eq(label, title)).data.length, 1, 'denied action replay must not duplicate content');
    await publicReload();
    assert.equal(await (section === 'dokumentasi' ? visitor.locator(anchor).getByRole('img', { name: title, exact: true }) : visitor.locator(anchor).getByText(title, { exact: true })).count(), 0);
    await openAdminEditors(page);
    const edit = row().getByRole('form', { name: `Edit ${title}`, exact: true });
    await edit.getByLabel('Status', { exact: true }).selectOption('published');
    await submit(edit.getByRole('button', { name: 'Simpan perubahan', exact: true }), section);
    await visitor.reload({ waitUntil: 'networkidle' });
    for (const width of [320, 640, 1440]) {
      await visitor.setViewportSize({ width, height: 900 });
      assert.equal(await visitor.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, `${section} published content fits at ${width}px`);
      assert.deepEqual((await new AxeBuilder({ page: visitor }).include(anchor).analyze()).violations, []);
    }
    if (section === 'pengurus') {
      const card = visitor.locator('.member-card').filter({ has: visitor.getByRole('heading', { name: title, exact: true }) });
      assert.equal(await visitor.locator('.member-card').first().locator('h3').textContent(), title);
      assert.equal(await card.locator('.member-photo-label').count(), 0);
      assert.equal(await card.locator('img').getAttribute('alt'), 'Alt Foto pengurus');
      await card.scrollIntoViewIfNeeded();
      await card.locator('img').evaluate((node) => node.decode());
      assert.equal(await card.locator('img').evaluate((node) => node.complete && node.naturalWidth > 0), true);
      const id = await upload(row(), 'Foto pengurus');
      assert.equal((await admin.from(table).select('photo_asset_id').eq('id', entry.data.id).single()).data.photo_asset_id, id);
      await row().getByRole('button', { name: 'Lepaskan foto pengurus', exact: true }).click();
      await submit(edit.getByRole('button', { name: 'Simpan perubahan', exact: true }), section);
      await visitor.reload({ waitUntil: 'networkidle' });
      assert.equal(await card.locator('.member-photo-label').textContent(), 'Foto ilustrasi');
    } else if (section === 'riset') {
      const card = visitor.locator('.publication-card').filter({ has: visitor.getByRole('heading', { name: title, exact: true }) });
      assert.equal(await visitor.locator('.publication-card').first().locator('h3').textContent(), title);
      const articleHref = await card.getByRole('link', { name: 'Baca selengkapnya' }).getAttribute('href');
      assert.equal(articleHref, `/publikasi/${entry.data.id}`);
      const detail = await publicContext.newPage();
      await detail.goto(`${base}${articleHref}`, { waitUntil: 'networkidle' });
      const href = await detail.getByRole('link', { name: 'Unduh riset contoh', exact: true }).getAttribute('href');
      assert.match(href, /^\/api\/assets\//);
      assert.equal(await visitor.locator('#publikasi .preview-label').count(), 0);
      const original = await fetch(`${base}${href}`);
      assert.equal(original.status, 200); assert.equal(original.headers.get('content-type'), 'application/pdf');
      assert.match(await original.text(), /original/);
      await card.scrollIntoViewIfNeeded(); await card.locator('img').evaluate((node) => node.decode());
      await upload(row(), 'File riset', Buffer.from('%PDF-1.4\nreplaced\n%%EOF\n'), 'updated.pdf', 'application/pdf');
      assert.match(await (await fetch(`${base}${href}`)).text(), /replaced/, 'published download follows replacement');
      await upload(row(), 'Sampul riset');
      await detail.reload({ waitUntil: 'networkidle' });
      assert.equal(await detail.locator('article img').count(), 1, 'detail follows cover replacement');
      await row().getByRole('button', { name: 'Lepaskan file riset', exact: true }).click();
      await row().getByRole('button', { name: 'Lepaskan sampul riset', exact: true }).click();
      await edit.getByLabel('Tautan HTTPS (opsional)', { exact: true }).fill('http://example.com/unsafe');
      await submit(edit.getByRole('button', { name: 'Simpan perubahan', exact: true }), section);
      await edit.getByRole('alert').filter({ hasText: 'Periksa' }).waitFor();
      await edit.getByLabel('Tautan HTTPS (opsional)', { exact: true }).fill('https://example.com/research');
      await submit(edit.getByRole('button', { name: 'Simpan perubahan', exact: true }), section);
      await publicReload();
      assert.equal(await card.getByRole('link').getAttribute('href'), articleHref);
      await detail.reload({ waitUntil: 'networkidle' });
      assert.equal(await detail.getByRole('link', { name: 'Unduh riset contoh', exact: true }).getAttribute('href'), 'https://example.com/research');
      assert.equal(await card.locator('img').count(), 0);
      await edit.getByLabel('Tautan HTTPS (opsional)', { exact: true }).fill('');
      await submit(edit.getByRole('button', { name: 'Simpan perubahan', exact: true }), section);
      await publicReload();
      assert.equal(await card.getByRole('link', { name: 'Baca selengkapnya' }).getAttribute('href'), articleHref);
      await detail.reload({ waitUntil: 'networkidle' });
      assert.equal(await detail.getByRole('heading', { name: 'Lampiran & sumber' }).count(), 0, 'absent attachment never produces a fake action');
      await detail.close();
      assert.match(await visitor.locator('#disclaimer').textContent(), /bukan\s+merupakan anjuran transaksi investasi/);
    } else {
      const image = visitor.getByRole('img', { name: title, exact: true });
      assert.equal(await visitor.locator('#kegiatan figure').first().locator('img').getAttribute('alt'), title);
      await image.scrollIntoViewIfNeeded(); await image.evaluate((node) => node.decode());
      assert.equal(await visitor.getByText('Caption contoh lokal.', { exact: true }).count(), 1);
      assert.equal(await visitor.locator('#kegiatan .event-card').count(), 0);
      const id = await upload(row(), 'Gambar dokumentasi');
      await row().getByRole('button', { name: 'Lepaskan gambar dokumentasi', exact: true }).click();
      await submit(edit.getByRole('button', { name: 'Simpan perubahan', exact: true }), section);
      await edit.getByRole('alert').filter({ hasText: 'Periksa' }).waitFor();
      await row().getByLabel('Gambar dokumentasi', { exact: true }).selectOption(id);
      await edit.getByLabel('Caption (opsional)', { exact: true }).fill('');
      await submit(edit.getByRole('button', { name: 'Simpan perubahan', exact: true }), section);
      await publicReload();
      assert.equal(await visitor.getByText('Caption contoh lokal.', { exact: true }).count(), 0);
      assert.equal(await image.count(), 1);
    }
    await edit.getByLabel('Urutan', { exact: true }).fill('999');
    await submit(edit.getByRole('button', { name: 'Simpan perubahan', exact: true }), section);
    await publicReload();
    const last = visitor.locator(section === 'pengurus' ? '.member-card h3' : section === 'riset' ? '.publication-card h3' : '#kegiatan figure img').last();
    assert.equal(section === 'dokumentasi' ? await last.getAttribute('alt') : await last.textContent(), title);
    assert.equal(await visitor.locator(anchor).getByText('Data contoh · nama dan foto pengurus resmi akan diperbarui.', { exact: true }).count(), 0,
      'Published CMS members must not be labeled as examples');
    for (const width of [320, 640, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true,
        JSON.stringify(await page.evaluate(() => [...document.querySelectorAll('main *')]
          .filter((node) => node.getBoundingClientRect().right > innerWidth)
          .slice(0, 12).map((node) => ({ tag: node.tagName, class: node.className, width: node.getBoundingClientRect().width })))));
      assert.deepEqual((await new AxeBuilder({ page }).analyze()).violations, []);
    }
    await row().getByRole('button', { name: 'Hapus konten', exact: true }).click();
    const cancel = row().getByRole('button', { name: 'Batal', exact: true });
    await cancel.waitFor();
    // Visibility precedes the animation-frame focus transfer in ContentDelete.
    await page.waitForFunction((node) => node === document.activeElement, await cancel.elementHandle());
    assert.equal(await cancel.evaluate((node) => node === document.activeElement), true);
    await page.keyboard.press('Escape');
    await row().getByRole('button', { name: 'Hapus konten', exact: true }).click();
    const deleteRequest = await submit(row().getByRole('button', { name: 'Ya, hapus konten', exact: true }), section);
    await row().waitFor({ state: 'detached' });
    await verifyActionDenial(deleteRequest, section);
    await publicReload();
    assert.equal(await visitor.locator(anchor).evaluate((node) => node.outerHTML), baseline);
    const ids = (await admin.from(table).select('id').eq('status', 'published')).data.map((entry) => entry.id);
    publications.set(table, ids);
    assert.equal((await admin.from(table).update({ status: 'draft' }).in('id', ids)).error, null);
    await publicReload();
    assert.equal(await visitor.locator(`${anchor} ${section === 'pengurus' ? '.member-card' : section === 'riset' ? '.publication-card' : 'figure'}`).count(), 0);
    const emptyMessage = section === 'pengurus' ? 'Informasi pengurus belum tersedia.' : section === 'riset'
      ? 'Belum ada publikasi yang diterbitkan.' : 'Belum ada dokumentasi kegiatan yang diterbitkan.';
    assert.ok((await visitor.locator(anchor).innerText()).includes(emptyMessage), 'Empty published content must have an honest visible state');
    assert.equal(await visitor.locator(anchor).getByText('Pratinjau konten', { exact: true }).count(), 0);
    assert.equal((await admin.from(table).update({ status: 'published' }).in('id', ids)).error, null);
    publications.delete(table);
    mkdirSync('artifacts/phase3', { recursive: true });
    await page.screenshot({ path: `artifacts/phase3/${section}-admin.png`, fullPage: true });
    console.log(`PASS: ${section} browser CRUD/status/order/assets, action replay denies anonymous/non-admin/CSRF, keyboard confirmation, 320/640/1440px + axe, no-change/no-draft-leak/empty.`);
  }
  assert.deepEqual(errors, []);
} finally {
  for (const [table, ids] of publications) if (ids.length) await admin.from(table).update({ status: 'published' }).in('id', ids);
  for (const [table, id] of created) await admin.from(table).delete().eq('id', id);
  for (const id of assetIds) assert.equal((await handleAssetDelete(new Request('http://127.0.0.1/api/admin/assets', { method: 'DELETE' }), id, deps)).status, 200);
  await admin.auth.signOut({ scope: 'local' }); await nonadmin.auth.signOut({ scope: 'local' }); await browser.close();
}
