import { assertReleaseApi } from '../support/local-target.mjs';
// Opt-in actual admin/browser workflow. All content fixtures are owned/removed.
import assert from 'node:assert/strict';
import { readFileSync, mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { createClient } from '@supabase/supabase-js';
import { openAdminEditors } from './admin-ui-helpers.mjs';

const f = JSON.parse(readFileSync(process.env.LOCAL_SUPABASE_FIXTURE, 'utf8'));
assertReleaseApi(f.apiUrl);
const base = process.env.LOCAL_APP_URL ?? 'http://127.0.0.1:3101';
assert.equal(new URL(base).hostname, '127.0.0.1');
const { chromium } = await import(process.env.UI_PLAYWRIGHT_MODULE ? pathToFileURL(resolve(process.env.UI_PLAYWRIGHT_MODULE)).href : 'playwright');
const { default: AxeBuilder } = await import(process.env.UI_AXE_MODULE ? pathToFileURL(resolve(process.env.UI_AXE_MODULE)).href : '@axe-core/playwright');
const browser = await chromium.launch({ channel: process.env.UI_BROWSER_CHANNEL || undefined, headless: true });
const context = await browser.newContext(), publicContext = await browser.newContext();
const page = await context.newPage(), visitor = await publicContext.newPage();
page.setDefaultTimeout(30000); page.setDefaultNavigationTimeout(90000); visitor.setDefaultNavigationTimeout(90000);
const u = f.users.find((entry) => entry.kind === 'admin');
const client = createClient(f.apiUrl, f.publishableKey, { auth: { persistSession: false } });
assert.equal((await client.auth.signInWithPassword({ email: u.email, password: u.password })).error, null);
const title = `Contoh artikel ${crypto.randomUUID()}`;
const body = `Paragraf pertama ${crypto.randomUUID()}.\n\n<script>globalThis.__articleAttack=true</script>\nRasio < 10.\n\n${'P'.repeat(2000)}`;
let id;
const errors = []; visitor.on('pageerror', (error) => errors.push(error.message));
const row = () => page.getByRole('region', { name: title, exact: true });
async function submit(form) {
  await Promise.all([page.waitForResponse((response) => response.request().method() === 'POST' && response.url().endsWith('/admin/riset')), form.locator('button[type=submit]').click()]);
  await page.waitForLoadState('networkidle');
}
async function reloadEditor() {
  await page.goto(`${base}/admin/riset`, { waitUntil: 'networkidle' });
  await openAdminEditors(page);
  return row().getByRole('form', { name: `Edit ${title}`, exact: true });
}
try {
  await page.goto(`${base}/admin/login`, { waitUntil: 'networkidle' });
  await page.getByLabel('Email', { exact: true }).fill(u.email); await page.getByLabel('Password', { exact: true }).fill(u.password);
  await page.getByRole('button', { name: 'Masuk', exact: true }).click(); await page.waitForURL(`${base}/admin`);
  await page.goto(`${base}/admin/riset`, { waitUntil: 'networkidle' }); await openAdminEditors(page);
  const add = page.getByRole('region', { name: 'Tambah konten', exact: true });
  for (const [label, value] of [['Kategori', 'Contoh kajian'], ['Tanggal sumber', '2026-12-17'], ['Judul riset', title], ['Deskripsi', 'Ringkasan publikasi uji lokal.'], ['Isi artikel (opsional)', body], ['Penulis', 'Tim uji lokal'], ['Label tombol', 'Lihat sumber'], ['Tautan HTTPS (opsional)', 'https://example.com/research']]) await add.getByLabel(label, { exact: true }).fill(value);
  await submit(add.getByRole('form', { name: 'Tambah riset', exact: true }));
  await row().waitFor();
  const created = await client.from('research').select('id,article_body').eq('title', title).single(); assert.equal(created.error, null);
  id = created.data.id; assert.equal(created.data.article_body, body);
  const href = `/publikasi/${id}`;
  for (const request of [visitor.request, page.request]) {
    const raw = await (await request.get(`${base}${href}`)).text();
    assert.equal(raw.includes(title), false, 'draft title must not leak even with an admin session');
    assert.equal(raw.includes('Paragraf pertama'), false);
  }
  let edit = await reloadEditor();
  assert.equal(await edit.getByLabel('Isi artikel (opsional)', { exact: true }).inputValue(), body);
  await edit.getByLabel('Isi artikel (opsional)', { exact: true }).fill('x'.repeat(50001));
  await submit(edit); await edit.getByRole('alert').filter({ hasText: 'Periksa' }).waitFor();
  assert.equal((await edit.getByLabel('Isi artikel (opsional)', { exact: true }).inputValue()).length, 50001);
  assert.equal((await client.from('research').select('article_body').eq('id', id).single()).data.article_body, body);
  await edit.getByLabel('Isi artikel (opsional)', { exact: true }).fill(body);
  await edit.getByLabel('Status', { exact: true }).selectOption('published'); await submit(edit);
  await visitor.goto(base, { waitUntil: 'networkidle' });
  const card = visitor.locator('.publication-card').filter({ hasText: title });
  assert.equal(await card.getByRole('link', { name: 'Baca selengkapnya' }).getAttribute('href'), href);
  assert.equal(await card.getByRole('link', { name: 'Baca selengkapnya' }).getAttribute('target'), null);
  assert.equal((await visitor.locator('body').textContent()).includes('Paragraf pertama'), false);
  await card.getByRole('link', { name: 'Baca selengkapnya' }).click(); await visitor.waitForURL(`${base}${href}`);
  await visitor.getByRole('heading', { name: title, exact: true }).waitFor();
  assert.equal((await visitor.title()).includes(title), true);
  assert.equal(await visitor.locator('article script').count(), 0);
  assert.equal(await visitor.evaluate(() => globalThis.__articleAttack), undefined);
  assert.equal((await visitor.locator('article').textContent()).includes('<script>globalThis.__articleAttack=true</script>'), true);
  assert.equal(await visitor.getByRole('link', { name: 'Lihat sumber', exact: true }).getAttribute('href'), 'https://example.com/research');
  mkdirSync('artifacts/research-articles', { recursive: true });
  for (const width of [320, 640, 1440]) {
    await visitor.setViewportSize({ width, height: 900 });
    assert.equal(await visitor.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
    assert.deepEqual((await new AxeBuilder({ page: visitor }).analyze()).violations.map(({ id }) => id), []);
    await visitor.screenshot({ path: `artifacts/research-articles/article-${width}.png`, fullPage: true });
  }
  edit = await reloadEditor();
  await edit.getByLabel('Isi artikel (opsional)', { exact: true }).fill('Isi artikel diperbarui.');
  await submit(edit);
  await visitor.reload({ waitUntil: 'networkidle' }); await visitor.getByText('Isi artikel diperbarui.', { exact: true }).waitFor();
  edit = await reloadEditor(); await edit.getByLabel('Status', { exact: true }).selectOption('draft'); await submit(edit);
  await visitor.reload({ waitUntil: 'networkidle' }); await visitor.getByRole('heading', { name: 'Halaman tidak ditemukan', exact: true }).waitFor();
  assert.equal((await visitor.locator('body').textContent()).includes(title), false);
  const robots = await visitor.locator('meta[name=robots]').evaluateAll((nodes) => nodes.map((node) => node.getAttribute('content')));
  assert.ok(robots.length > 0 && robots.every((value) => value.includes('noindex')));
  edit = await reloadEditor(); await edit.getByLabel('Status', { exact: true }).selectOption('published'); await submit(edit);
  await visitor.goto(`${base}${href}`, { waitUntil: 'networkidle' }); await visitor.getByRole('heading', { name: title, exact: true }).waitFor();
  await row().getByRole('button', { name: 'Hapus konten', exact: true }).click();
  await submit(row().getByRole('form', { name: `Hapus ${title}`, exact: true }));
  await row().waitFor({ state: 'detached' });
  await visitor.reload({ waitUntil: 'networkidle' }); await visitor.getByRole('heading', { name: 'Halaman tidak ditemukan', exact: true }).waitFor();
  await visitor.goto(`${base}/publikasi/res-1`, { waitUntil: 'networkidle' });
  await visitor.getByText('Isi artikel lengkap belum ditambahkan.', { exact: true }).waitFor();
  await visitor.goto(`${base}/publikasi/no-such-research`, { waitUntil: 'networkidle' });
  await visitor.getByRole('heading', { name: 'Halaman tidak ditemukan', exact: true }).waitFor();
  assert.deepEqual(errors, []);
  console.log('PASS: real draft body CRUD, failed validation retention, admin/anonymous draft denial, same-tab card→article, escaped XSS text, safe source, metadata, 320/640/1440px + axe, edit/unpublish revisit, legacy/missing detail.');
} finally {
  // Also find a record if an assertion fails before its generated ID is captured.
  const result = await client.from('research').delete().eq('title', title);
  assert.equal(result.error, null); await client.auth.signOut({ scope: 'local' }); await browser.close();
}
