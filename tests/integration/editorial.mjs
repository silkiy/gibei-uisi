import { assertReleaseApi } from '../support/local-target.mjs';
// Opt-in real local Auth/RLS/Storage test for P3-02 through P3-04.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createClient } from '@supabase/supabase-js';
import { requireAdmin } from '../../src/lib/admin/auth.ts';
import { mutateContent } from '../../src/lib/admin/editorial-records.ts';
import { CONTENT_TABLES } from '../../src/lib/admin/editorial-validation.ts';
import { readPublicContent, projectMember, projectResearch, projectDocumentation } from '../../src/lib/admin/public-content.ts';
import { handleAssetUpload } from '../../src/lib/admin/legacy-asset-upload.ts';
import { handleAssetDelete } from '../../src/lib/admin/asset-upload.ts';

assert.ok(process.env.LOCAL_SUPABASE_FIXTURE);
const fixture = JSON.parse(readFileSync(process.env.LOCAL_SUPABASE_FIXTURE, 'utf8'));
assertReleaseApi(fixture.apiUrl);
const client = () => createClient(fixture.apiUrl, fixture.publishableKey, { auth: { persistSession: false, autoRefreshToken: false } });
const admin = client(), nonadmin = client(), anon = client();
for (const [target, kind] of [[admin, 'admin'], [nonadmin, 'nonadmin']]) {
  const user = fixture.users.find((entry) => entry.kind === kind);
  assert.equal((await target.auth.signInWithPassword({ email: user.email, password: user.password })).error, null);
}
const assetDeps = { requireAdmin, async createSupabaseServerClient() { return admin; }, revalidatePath() {} };
const deps = (target) => ({ client: target, authorize: () => requireAdmin(target), revalidate() {} });
const assets = [], records = [];
async function upload(kind, bytes, name, type) {
  const form = new FormData();
  form.set('file', new File([bytes], name, { type })); form.set('kind', kind); form.set('alt', 'Contoh gambar lokal');
  const response = await handleAssetUpload(new Request('http://127.0.0.1/api/admin/assets', { method: 'POST', body: form }), assetDeps);
  assert.equal(response.status, 201);
  const asset = await response.json(); assets.push(asset.id); return asset.id;
}
try {
  const photo = await upload('image', Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/lWQAAAAASUVORK5CYII=', 'base64'), 'photo.png', 'image/png');
  const file = await upload('pdf', Buffer.from('%PDF-1.4\n%%EOF\n'), 'research.pdf', 'application/pdf');
  const marker = crypto.randomUUID();
  const base = { status: 'draft', sort_order: 0 };
  const cases = [
    ['pengurus', { ...base, name: `Local ${marker}`, role: 'Ketua', photo_asset_id: photo }, projectMember],
    ['riset', { ...base, category: 'Kajian', date: '2026-12-15', title: `Local ${marker}`, description: 'Deskripsi lokal', author: 'Tim', action_label: 'Unduh', link_url: null, file_asset_id: file, cover_asset_id: photo }, projectResearch],
    ['dokumentasi', { ...base, image_asset_id: photo, image_path: null, alt: `Local ${marker}`, caption: null }, projectDocumentation],
  ];
  for (const [section, input, project] of cases) {
    const table = CONTENT_TABLES[section];
    for (const target of [anon, nonadmin]) {
      assert.equal((await mutateContent(section, { operation: 'create', input }, deps(target))).ok, false);
      assert.ok((await target.from(table).insert({ ...input, id: `local-${crypto.randomUUID()}` })).error);
    }
    assert.equal((await mutateContent(section, { operation: 'create', input }, deps(admin))).ok, true);
    const label = section === 'pengurus' ? 'name' : section === 'riset' ? 'title' : 'alt';
    const created = await admin.from(table).select('*').eq(label, input[label]).single();
    assert.equal(created.error, null); const row = created.data; records.push([table, row.id]);
    assert.equal((await anon.from(table).select('id').eq('id', row.id)).data.length, 0);
    assert.equal((await readPublicContent(admin, section)).rows.some((entry) => entry.id === row.id), false);
    const publish = { operation: 'update', id: row.id, version: row.updated_at, input: { ...input, status: 'published' } };
    assert.equal((await mutateContent(section, publish, deps(admin))).ok, true);
    const publicData = await readPublicContent(anon, section);
    assert.equal(publicData.rows[0].id, row.id);
    const projection = project(publicData.rows[0], publicData.assets);
    for (const key of ['status', 'updated_at', 'owner_admin_id', 'storage_path', 'bucket']) assert.equal(key in projection, false);
    assert.equal((await mutateContent(section, publish, deps(admin))).ok, false, 'stale edits denied');
    assert.equal((await mutateContent(section, { operation: 'delete', id: row.id, version: row.updated_at }, deps(admin))).ok, false);
    for (const target of [anon, nonadmin]) {
      await target.from(table).update({ status: 'draft' }).eq('id', row.id);
      await target.from(table).delete().eq('id', row.id);
      assert.equal((await admin.from(table).select('status').eq('id', row.id).single()).data.status, 'published');
    }
    const latest = (await admin.from(table).select('updated_at').eq('id', row.id).single()).data.updated_at;
    assert.equal((await mutateContent(section, { operation: 'update', id: row.id, version: latest, input }, deps(admin))).ok, true);
    assert.equal((await readPublicContent(anon, section)).rows.some((entry) => entry.id === row.id), false);
    console.log(`PASS: ${section} real CRUD/publish/unpublish/order, private projection, stale guards and anonymous/non-admin RLS.`);
  }
  // Shared photo remains protected while any content references it.
  assert.equal((await handleAssetDelete(new Request('http://127.0.0.1/api/admin/assets', { method: 'DELETE' }), photo, assetDeps)).status, 409);
} finally {
  for (const [table, id] of records.reverse()) assert.equal((await admin.from(table).delete().eq('id', id)).error, null);
  for (const id of assets.reverse()) assert.equal((await handleAssetDelete(new Request('http://127.0.0.1/api/admin/assets', { method: 'DELETE' }), id, assetDeps)).status, 200);
  await admin.auth.signOut({ scope: 'local' }); await nonadmin.auth.signOut({ scope: 'local' });
}
