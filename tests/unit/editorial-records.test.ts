import test from 'node:test';
import assert from 'node:assert/strict';
import type { SupabaseClient } from '@supabase/supabase-js';
import { mutateContent } from '../../src/lib/admin/editorial-records.ts';
import { readPublicContent, projectMember, projectResearch, projectDocumentation } from '../../src/lib/admin/public-content.ts';

const id = '11111111-1111-4111-8111-111111111111';
const version = '2026-12-15T00:00:00.000Z';
const base = { status: 'published', sort_order: 10 };
const member = { ...base, name: 'Nama', role: 'Ketua', photo_asset_id: id };
const research = { ...base, category: 'Kajian', date: '2026-12-15', title: 'Riset', description: 'Deskripsi', author: 'Tim', action_label: 'Baca', link_url: null, file_asset_id: id, cover_asset_id: null };
const doc = { ...base, image_asset_id: id, image_path: null, alt: 'Foto kegiatan', caption: null };
const asset = { id, kind: 'image', mime: 'image/png', size_bytes: 100, width: null, height: null, storage_path: 'image/test/photo.png', bucket: 'admin-assets', alt: 'Foto pengurus', title: null, caption: null, is_public: true, created_at: version };

function setup(options: { denied?: boolean; missing?: boolean; asset?: unknown } = {}) {
  const writes: unknown[] = [], paths: string[] = [], filters: unknown[] = [];
  let table = '';
  const query = {
    select() { return query; }, eq(...args: unknown[]) { filters.push(args); return query; },
    insert(value: unknown) { writes.push(value); return query; },
    update(value: unknown) { writes.push(value); return query; },
    delete() { writes.push('delete'); return query; },
    async maybeSingle() { return { data: table === 'assets' ? options.asset ?? asset : options.missing ? null : { id: 'row-id' }, error: null }; },
  };
  const client = { from(name: string) { table = name; return query; } } as unknown as SupabaseClient;
  return { writes, paths, filters, deps: { client, async authorize() { if (options.denied) throw new Error('private'); }, revalidate(path: string) { paths.push(path); } } };
}

test('all content mutations deny unauthorized access and unknown keys before writes', async () => {
  for (const section of ['pengurus', 'riset', 'dokumentasi'] as const) {
    const state = setup({ denied: true });
    const result = await mutateContent(section, { operation: 'create', input: {} }, state.deps);
    assert.equal(result.ok, false);
    assert.deepEqual(state.writes, []);
  }
  const invalid = setup();
  assert.equal((await mutateContent('pengurus', { operation: 'create', input: { ...member, owner_admin_id: id } }, invalid.deps)).ok, false);
  assert.deepEqual(invalid.writes, []);
});

test('attached images require correct kind, informative alt and public availability when published', async () => {
  for (const change of [{ kind: 'pdf', mime: 'application/pdf' }, { alt: '' }, { is_public: false }]) {
    const state = setup({ asset: { ...asset, ...change } });
    assert.equal((await mutateContent('pengurus', { operation: 'create', input: member }, state.deps)).ok, false);
    assert.deepEqual(state.writes, []);
  }
  const valid = setup();
  assert.equal((await mutateContent('pengurus', { operation: 'create', input: member }, valid.deps)).ok, true);
  assert.deepEqual(valid.paths, ['/', '/admin/pengurus']);
  assert.match((valid.writes[0] as { id: string }).id, /^mem-/);
});

test('research file kinds exclude image and allow PDF/slide/document', async () => {
  assert.equal((await mutateContent('riset', { operation: 'create', input: research }, setup().deps)).ok, false);
  for (const [kind, mime] of [['pdf', 'application/pdf'], ['slide', 'application/vnd.ms-powerpoint'], ['document', 'text/plain']]) {
    const state = setup({ asset: { ...asset, kind, mime } });
    assert.equal((await mutateContent('riset', { operation: 'create', input: research }, state.deps)).ok, true);
    assert.deepEqual(state.paths, ['/', '/admin/riset', '/publikasi/row-id']);
  }
});

test('article edit, unpublish and delete invalidate detail only after applied writes', async () => {
  for (const operation of ['update', 'delete'] as const) {
    const state = setup();
    assert.equal((await mutateContent('riset', { operation, id: 'res-test', version,
      input: { ...research, status: 'draft', file_asset_id: null, article_body: 'New text' } }, state.deps)).ok, true);
    assert.deepEqual(state.paths, ['/', '/admin/riset', '/publikasi/row-id']);
    const stale = setup({ missing: true });
    assert.equal((await mutateContent('riset', { operation, id: 'res-test', version,
      input: { ...research, file_asset_id: null } }, stale.deps)).ok, false);
    assert.deepEqual(stale.paths, []);
  }
});

test('new documentation requires upload; old static path can be edited; stale mutation is rejected', async () => {
  const legacy = { ...doc, image_asset_id: null, image_path: '/images/hero-community-v3.png' };
  assert.equal((await mutateContent('dokumentasi', { operation: 'create', input: legacy }, setup().deps)).ok, false);
  const stale = setup({ missing: true });
  assert.equal((await mutateContent('dokumentasi', { operation: 'update', id: 'doc-1', version, input: legacy }, stale.deps)).ok, false);
  assert.deepEqual(stale.filters, [['id', 'doc-1'], ['updated_at', version]]);
});

test('public member projection uses only safe image id/alt and placeholder for missing/private media', () => {
  const images = new Map([[id, { id, kind: 'image', alt: 'Portrait', isPublic: true }]]);
  const result = projectMember({ ...member, id: 'mem-1', owner_admin_id: 'secret' }, images);
  assert.deepEqual(result, { id: 'mem-1', name: 'Nama', role: 'Ketua', photo: { id, alt: 'Portrait' } });
  assert.equal(projectMember({ ...member, id: 'mem-1' }, new Map()).photo, null);
});

test('public research CTA is active only for verified files or safe HTTPS; unsafe/unavailable destinations disabled', () => {
  const files = new Map([[id, { id, kind: 'pdf', alt: '', isPublic: true }]]);
  assert.equal(projectResearch({ ...research, id: 'res-1' }, files).href, `/api/assets/${id}`);
  assert.equal(projectResearch({ ...research, id: 'res-1' }, new Map()).href, null);
  assert.equal(projectResearch({ ...research, id: 'res-1', file_asset_id: null, link_url: 'https://example.com/a' }, new Map()).href, 'https://example.com/a');
  assert.throws(() => projectResearch({ ...research, id: 'res-1', file_asset_id: null, link_url: 'javascript:x' }, new Map()));
});

test('documentation projection never leaks source paths of uploaded assets and skips unavailable media', () => {
  const images = new Map([[id, { id, kind: 'image', alt: 'Photo', isPublic: true }]]);
  assert.deepEqual(projectDocumentation({ ...doc, id: 'doc-1' }, images), { id: 'doc-1', src: `/api/assets/${id}`, alt: 'Foto kegiatan', caption: null });
  assert.equal(projectDocumentation({ ...doc, id: 'doc-1' }, new Map()), null);
  assert.equal(projectDocumentation({ ...doc, id: 'doc-1', image_asset_id: null, image_path: '/images/hero-community-v3.png' }, new Map())?.src, '/images/hero-community-v3.png');
});

test('public reads explicitly filter published records and preserve successful empty results for every section', async () => {
  for (const section of ['pengurus', 'riset', 'dokumentasi'] as const) {
    const calls: unknown[] = [];
    const query = {
      select() { return query; }, eq(...args: unknown[]) { calls.push(args); return query; },
      order(column: string) { calls.push(column); return query; },
      then(resolve: (value: unknown) => unknown) { return Promise.resolve({ data: [], error: null }).then(resolve); },
    };
    const result = await readPublicContent({ from: () => query } as unknown as SupabaseClient, section);
    assert.deepEqual(result.rows, []);
    assert.equal(result.assets.size, 0);
    assert.deepEqual(calls, [['status', 'published'], 'sort_order', 'id']);
  }
});

test('unavailable reads are not mistaken for empty results and direct draft projections fail closed', async () => {
  const query = {
    select() { return query; }, eq() { return query; }, order() { return query; },
    then(resolve: (value: unknown) => unknown) { return Promise.resolve({ data: null, error: { message: 'private' } }).then(resolve); },
  };
  await assert.rejects(readPublicContent({ from: () => query } as unknown as SupabaseClient, 'pengurus'), /Source unavailable/);
  assert.throws(() => projectMember({ ...member, id: 'mem-1', status: 'draft' }, new Map()));
  assert.throws(() => projectResearch({ ...research, id: 'res-1', status: 'draft' }, new Map()));
  assert.throws(() => projectDocumentation({ ...doc, id: 'doc-1', status: 'draft' }, new Map()));
});
