import test from 'node:test';
import assert from 'node:assert/strict';
import type { SupabaseClient } from '@supabase/supabase-js';
import { handleAssetUpload, handleAssetReplace } from '../../src/lib/admin/legacy-asset-upload.ts';
import { AdminDeniedError } from '../../src/lib/admin/auth.ts';
import { MAX_ASSET_SIZE_BYTES } from '../../src/lib/admin/asset-validation.ts';

const PNG = Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
const SAFE_RESPONSE_KEYS = ['id', 'kind', 'mime', 'sizeBytes', 'width', 'height', 'alt', 'caption', 'title', 'isPublic', 'createdAt'];

function makeFile(overrides: { name?: string; type?: string; bytes?: Uint8Array } = {}): File {
  return new File([(overrides.bytes ?? PNG) as BlobPart], overrides.name ?? 'photo.png', { type: overrides.type ?? 'image/png' });
}

function formData(file = makeFile()): FormData {
  const data = new FormData();
  data.append('file', file);
  data.append('kind', 'image');
  data.append('alt', 'Foto kegiatan GIBEI');
  data.append('caption', 'Dokumentasi contoh');
  data.append('title', 'Foto kegiatan');
  return data;
}

function makeRequest(data: FormData, headers: Record<string, string> = {}): Request {
  return new Request('http://127.0.0.1/api/admin/assets', { method: 'POST', body: data, headers });
}

function rawInserted(row: Record<string, unknown>) {
  return {
    ...row,
    created_at: '2026-12-11T00:00:00.000Z',
    updated_at: '2026-12-11T00:00:00.000Z',
    owner_admin_id: 'admin-id',
    storagePath: undefined,
  };
}

function makeSupabase(options: { uploadError?: boolean; insertError?: boolean } = {}) {
  const calls = {
    uploads: [] as Array<{ bucket: string; path: string; body: unknown; options: unknown }>,
    inserts: [] as Array<Record<string, unknown>>,
    removes: [] as Array<{ bucket: string; paths: string[] }>,
    deletes: [] as Array<{ table: string; id: unknown }>,
  };
  let storedAsset: { id: string; kind: string; storage_path: string } | null = null;

  const supabase = {
    async rpc() { return { data: true, error: null }; },
    from(table: string) {
      if (table === 'members') {
        return { select() { return { eq() { return { async then(resolve: (value: { data: []; error: null }) => void) { resolve({ data: [], error: null }); } }; } }; } };
      }
      if (table === 'research') {
        return { select() { return { eq() { return { async then(resolve: (value: { data: []; error: null }) => void) { resolve({ data: [], error: null }); } }; } }; } };
      }
      if (table === 'documentation') {
        return { select() { return { eq() { return { async then(resolve: (value: { data: []; error: null }) => void) { resolve({ data: [], error: null }); } }; } }; } };
      }
      if (table !== 'assets') throw new Error(`Unexpected table ${table}`);
      return {
        select() {
          return {
            eq(column: string, value: unknown) {
              if (column === 'storage_path') {
                return {
                  async then(resolve: (result: { data: Array<{ id: string }>; error: null }) => void) {
                    const data = storedAsset?.storage_path === value ? [{ id: storedAsset.id }] : [];
                    resolve({ data, error: null });
                  },
                };
              }
              assert.equal(column, 'id');
              return { async maybeSingle() { return { data: storedAsset?.id === value ? storedAsset : null, error: null }; } };
            },
          };
        },
        insert(row: Record<string, unknown>) {
          calls.inserts.push(row);
          return {
            select() {
              return {
                async single() {
                  if (options.insertError) return { data: null, error: { message: 'secret db error' } };
                  storedAsset = { id: String(row.id), kind: String(row.kind), storage_path: String(row.storage_path) };
                  return { data: rawInserted(row), error: null };
                },
              };
            },
          };
        },
        delete() {
          const filters = new Map<string, unknown>();
          const query = {
            eq(column: string, value: unknown) { filters.set(column, value); return query; },
            select() {
              return {
                async maybeSingle() {
                  const current = storedAsset;
                  const matches = current && filters.get('id') === current.id && filters.get('storage_path') === current.storage_path;
                  if (!matches) return { data: null, error: null };
                  calls.deletes.push({ table, id: current.id });
                  storedAsset = null;
                  return { data: { id: current.id }, error: null };
                },
              };
            },
          };
          return query;
        },
      };
    },
    storage: {
      from(bucket: string) {
        return {
          async upload(path: string, body: unknown, uploadOptions: unknown) {
            calls.uploads.push({ bucket, path, body, options: uploadOptions });
            return options.uploadError ? { data: null, error: { message: 'secret storage error' } } : { data: { path }, error: null };
          },
          async remove(paths: string[]) {
            calls.removes.push({ bucket, paths });
            return { data: [], error: null };
          },
          async exists() { return { data: false, error: null }; },
        };
      },
    },
  } as unknown as SupabaseClient;

  return { supabase, calls };
}

function deps(supabase: SupabaseClient, overrides: { adminError?: boolean; revalidated?: string[] } = {}) {
  const revalidated = overrides.revalidated ?? [];
  return {
    async requireAdmin() {
      if (overrides.adminError) throw new AdminDeniedError();
      return { id: 'admin-id', isActive: true, createdAt: '2026-12-11T00:00:00.000Z' };
    },
    async createSupabaseServerClient() { return supabase; },
    revalidatePath(path: string, type?: 'page') {
      if (path === '/publikasi/[id]') assert.equal(type, 'page');
      revalidated.push(path);
    },
  };
}

test('admin-only + strict unknown-key validation rejects before storage mutation', async () => {
  const { supabase, calls } = makeSupabase();
  const denied = await handleAssetUpload(makeRequest(formData()), deps(supabase, { adminError: true }));
  assert.equal(denied.status, 403);
  assert.equal(calls.uploads.length, 0);
  assert.equal(calls.inserts.length, 0);

  for (const key of ['id', 'storage_path', 'storagePath', 'bucket', 'mime', 'size_bytes', 'owner_admin_id', 'is_admin', 'is_public', 'status', 'role', 'created_at', 'updated_at', 'unknown']) {
    const polluted = formData();
    polluted.append(key, 'x');
    const response = await handleAssetUpload(makeRequest(polluted), deps(supabase));
    assert.equal(response.status, 400, key);
  }
  assert.equal(calls.uploads.length, 0);
  assert.equal(calls.inserts.length, 0);
});

test('valid image accepted; server id/path/storage fields + safe fields only; revalidate /', async () => {
  const { supabase, calls } = makeSupabase();
  const revalidated: string[] = [];
  const originalName = 'Foto Kegiatan.png';
  const response = await handleAssetUpload(makeRequest(formData(makeFile({ name: originalName }))), deps(supabase, { revalidated }));
  assert.equal(response.status, 201);
  const body = await response.json() as Record<string, unknown>;
  assert.deepEqual(Object.keys(body).sort(), [...SAFE_RESPONSE_KEYS].sort());
  for (const key of ['storage_path', 'storagePath', 'bucket', 'signedUrl', 'signed_url', 'owner_admin_id', 'ownerAdminId', 'originalName']) {
    assert.equal(key in body, false, key);
  }
  assert.equal(body.alt, 'Foto kegiatan GIBEI');
  assert.equal(body.caption, 'Dokumentasi contoh');
  assert.equal(body.title, 'Foto kegiatan');
  assert.equal(body.kind, 'image');
  assert.equal(body.mime, 'image/png');
  assert.equal(body.sizeBytes, PNG.byteLength);
  assert.equal(body.isPublic, true);
  assert.equal(body.id, calls.inserts[0].id);
  assert.notEqual(body.id, originalName);

  const insert = calls.inserts[0];
  assert.ok(insert);
  for (const key of ['id', 'kind', 'mime', 'size_bytes', 'storage_path', 'bucket', 'alt', 'caption', 'title', 'is_public', 'owner_admin_id']) {
    assert.ok(key in insert, key);
  }
  assert.equal(insert.id, body.id);
  assert.equal(insert.mime, 'image/png');
  assert.equal(insert.size_bytes, PNG.byteLength);
  assert.equal(insert.bucket, 'admin-assets');
  assert.equal(insert.is_public, true);
  assert.equal(insert.owner_admin_id, 'admin-id');
  assert.equal(insert.kind, 'image');
  const storagePath = insert.storage_path;
  assert.equal(typeof storagePath, 'string');
  assert.match(storagePath, /^image\/[0-9a-f-]{36}\/[0-9a-f-]{36}\.png$/i);
  assert.ok(!(storagePath as string).includes(originalName));
  assert.ok(!(storagePath as string).includes('..'));
  assert.ok(!(storagePath as string).includes('\\'));
  assert.ok(!(storagePath as string).startsWith('/'));
  assert.equal(calls.uploads[0].bucket, 'admin-assets');
  assert.equal(calls.uploads[0].path, storagePath);
  assert.deepEqual(calls.uploads[0].options, { contentType: 'image/png', upsert: false });
  assert.deepEqual(revalidated, ['/', '/publikasi/[id]']);
  assert.ok(!JSON.stringify(body).includes(String(storagePath)));
});

test('kind + alt + caption + title validated server-side; no client MIME/size trust', async () => {
  const { supabase } = makeSupabase();
  for (const mutate of [
    (data: FormData) => data.set('kind', 'svg'),
    (data: FormData) => data.set('kind', 'review'),
    (data: FormData) => data.set('alt', ''),
    (data: FormData) => data.set('alt', ' '),
    (data: FormData) => data.set('alt', 'x'.repeat(501)),
    (data: FormData) => data.set('caption', 'x'.repeat(1001)),
    (data: FormData) => data.set('title', 'x'.repeat(256)),
    (data: FormData) => data.set('file', makeFile({ type: 'image/jpeg' })),
    (data: FormData) => data.set('file', makeFile({ type: 'image/svg+xml' })),
    (data: FormData) => data.set('file', makeFile({ name: 'x.svg' })),
    (data: FormData) => data.set('file', makeFile({ name: 'x.html' })),
    (data: FormData) => data.set('file', makeFile({ name: 'x.exe' })),
    (data: FormData) => data.set('file', makeFile({ name: 'shell.php.png' })),
    (data: FormData) => data.set('file', makeFile({ name: 'x.docx' })),
    (data: FormData) => data.set('file', makeFile({ name: 'x.docx.html' })),
    (data: FormData) => data.set('file', makeFile({ name: '../x.png' })),
    (data: FormData) => data.set('file', makeFile({ name: '..\\x.png' })),
    (data: FormData) => data.set('file', makeFile({ name: '/x.png' })),
    (data: FormData) => data.set('file', makeFile({ name: 'x.png\0.jpg' })),
    (data: FormData) => data.set('file', makeFile({ name: 'x.png ' })),
    (data: FormData) => data.set('file', makeFile({ name: 'CON.png' })),
    (data: FormData) => data.set('file', makeFile({ name: 'x.png', bytes: new TextEncoder().encode('<svg></svg>') })),
    (data: FormData) => data.set('file', makeFile({ name: 'x.png', bytes: new TextEncoder().encode('<!DOCTYPE html><html></html>') })),
    (data: FormData) => data.set('file', makeFile({ name: 'x.png', bytes: Uint8Array.from([0x4d, 0x5a, 0x90, 0]) })),
  ]) {
    const data = formData();
    mutate(data);
    const response = await handleAssetUpload(makeRequest(data), deps(supabase));
    assert.equal(response.status, 400);
  }
});

test('non-File + wrong kind + missing required fields rejected', async () => {
  const { supabase } = makeSupabase();
  const missingFile = formData();
  missingFile.delete('file');
  const missingAlt = formData();
  missingAlt.delete('alt');
  const missingKind = formData();
  missingKind.delete('kind');
  for (const data of [new FormData(), missingFile, missingAlt, missingKind]) {
    const response = await handleAssetUpload(makeRequest(data), deps(supabase));
    assert.equal(response.status, 400);
  }
  const wrongKind = formData();
  wrongKind.set('kind', 'image');
  wrongKind.set('file', makeFile({ name: 'x.pdf', type: 'application/pdf', bytes: new TextEncoder().encode('%PDF-1.4\n') }));
  assert.equal((await handleAssetUpload(makeRequest(wrongKind), deps(supabase))).status, 400);
});

test('oversized rejected before reading bytes; Content-Length precheck; actual size checked', async () => {
  const { supabase, calls } = makeSupabase();
  const oversized = makeFile({ bytes: new Uint8Array(MAX_ASSET_SIZE_BYTES.image + 1) });
  oversized.slice(0, PNG.length); // size remains oversized; server must check actual byteLength + File.size
  const response = await handleAssetUpload(makeRequest(formData(oversized)), deps(supabase));
  assert.equal(response.status, 413);
  assert.equal(calls.uploads.length, 0);

  const precheck = await handleAssetUpload(makeRequest(formData(), { 'content-length': String(99 * 1024 * 1024) }), deps(supabase));
  assert.equal(precheck.status, 413);
  assert.equal(calls.uploads.length, 0);
});

test('upload and replacement cap actual streamed multipart bytes, including missing or false Content-Length', async () => {
  for (const replace of [false, true]) {
    for (const declaredLength of [undefined, '1']) {
      const { supabase, calls } = makeSupabase();
      let cancelled = false;
      let chunksRead = 0;
      const stream = new ReadableStream<Uint8Array>({
        pull(controller) {
          chunksRead += 1;
          controller.enqueue(new Uint8Array(1024 * 1024));
          if (chunksRead === 30) controller.close();
        },
        cancel() { cancelled = true; },
      }, { highWaterMark: 0 });
      const headers = new Headers({ 'content-type': 'multipart/form-data; boundary=test' });
      if (declaredLength !== undefined) headers.set('content-length', declaredLength);
      const request = new Request('http://127.0.0.1/api/admin/assets', {
        method: replace ? 'PUT' : 'POST', body: stream, headers, duplex: 'half',
      } as RequestInit);
      const dependencies = deps(supabase);
      const response = replace
        ? await handleAssetReplace(request, '00000000-0000-0000-0000-000000000123', dependencies)
        : await handleAssetUpload(request, dependencies);
      assert.equal(response.status, 413);
      assert.equal(cancelled, true);
      assert.ok(chunksRead < 30, 'must stop reading before draining oversized input');
      assert.equal(calls.uploads.length, 0);
      assert.equal(calls.inserts.length, 0);
    }
  }
});

test('multipart media type must match exactly, not just a prefix', async () => {
  for (const replace of [false, true]) {
    const { supabase, calls } = makeSupabase();
    const request = makeRequest(formData());
    const contentType = request.headers.get('content-type')!;
    request.headers.set('content-type', contentType.replace('multipart/form-data', 'multipart/form-data-extra'));
    const response = replace
      ? await handleAssetReplace(request, '00000000-0000-0000-0000-000000000123', deps(supabase))
      : await handleAssetUpload(request, deps(supabase));
    assert.equal(response.status, 400);
    assert.equal(request.bodyUsed, false, 'invalid media type must be rejected before parsing');
    assert.equal(calls.uploads.length, 0);
  }
});

test('approved 20 MiB PDF remains accepted including multipart headers and metadata', async () => {
  const { supabase, calls } = makeSupabase();
  const bytes = new Uint8Array(MAX_ASSET_SIZE_BYTES.pdf);
  bytes.set(new TextEncoder().encode('%PDF-1.7\n'));
  const data = formData(makeFile({ name: 'research.pdf', type: 'application/pdf', bytes }));
  data.set('kind', 'pdf');
  const response = await handleAssetUpload(makeRequest(data), deps(supabase));
  assert.equal(response.status, 201);
  assert.equal(calls.inserts[0].size_bytes, MAX_ASSET_SIZE_BYTES.pdf);
});

test('partial upload failure removes only generated object; no DB insert', async () => {
  const { supabase, calls } = makeSupabase({ uploadError: true });
  const response = await handleAssetUpload(makeRequest(formData()), deps(supabase));
  assert.equal(response.status, 500);
  assert.equal(calls.inserts.length, 0);
  assert.equal(calls.uploads.length, 1);
  assert.equal(calls.removes.length, 1);
  assert.deepEqual(calls.removes[0].paths, [calls.uploads[0].path]);
  assert.ok(!calls.removes[0].paths.includes('photo.png'));
  assert.equal(calls.removes[0].bucket, 'admin-assets');
});

test('same-origin checks reject cross-site POST while no-Origin non-browser + matching Origin are accepted', async () => {
  const { supabase, calls } = makeSupabase();
  const crossSite = makeRequest(formData(), { origin: 'https://evil.example' });
  assert.equal((await handleAssetUpload(crossSite, deps(supabase))).status, 403);
  assert.equal(calls.uploads.length, 0);
  assert.equal(calls.inserts.length, 0);

  const sameOrigin = makeRequest(formData(), { origin: 'http://127.0.0.1' });
  assert.equal((await handleAssetUpload(sameOrigin, deps(makeSupabase().supabase))).status, 201);
});

test('CSRF cannot spoof X-Forwarded-Host/Proto + scheme + origin matching', async () => {
  const { supabase, calls } = makeSupabase();
  const spoofed = makeRequest(formData(), { origin: 'https://evil.example' });
  spoofed.headers.set('x-forwarded-host', 'evil.example');
  spoofed.headers.set('x-forwarded-proto', 'https');
  spoofed.headers.set('host', 'evil.example');
  assert.equal((await handleAssetUpload(spoofed, deps(supabase))).status, 403);
  assert.equal(calls.uploads.length, 0);

  const schemeMismatch = makeRequest(formData(), { origin: 'https://127.0.0.1' });
  assert.equal((await handleAssetUpload(schemeMismatch, deps(supabase))).status, 403);
  assert.equal(calls.uploads.length, 0);

  const invalidOrigin = makeRequest(formData(), { origin: 'null' });
  invalidOrigin.headers.set('x-forwarded-host', '127.0.0.1');
  assert.equal((await handleAssetUpload(invalidOrigin, deps(supabase))).status, 403);
  assert.equal(calls.uploads.length, 0);
});

test('applied create + revalidation failure returns partial + does not roll back verified applied asset', async () => {
  const { supabase, calls } = makeSupabase();
  const revalidatedDeps = deps(supabase);
  revalidatedDeps.revalidatePath = () => { throw new Error('secret revalidation error'); };
  const response = await handleAssetUpload(makeRequest(formData()), revalidatedDeps);
  const body = await response.json() as { applied?: boolean; revalidated?: boolean; asset?: { id?: string }; error?: string };
  assert.equal(response.status, 500);
  assert.equal(body.applied, true);
  assert.equal(body.revalidated, false);
  assert.equal(typeof body.asset?.id, 'string');
  assert.equal(calls.inserts.length, 1);
  assert.equal(calls.removes.length, 0); // revalidation after verified applied sync isn't unverified rollback.
  assert.ok(!JSON.stringify(body).includes('secret revalidation error'));
  assert.ok(!JSON.stringify(body).includes(String(calls.uploads[0].path)));
});

test('partial DB insert failure removes generated object + verified generated metadata; no revalidation success', async () => {
  const { supabase, calls } = makeSupabase({ insertError: true });
  const revalidated: string[] = [];
  const response = await handleAssetUpload(makeRequest(formData()), deps(supabase, { revalidated }));
  const body = await response.json() as { error?: string; metadataRemoved?: boolean; objectRemoved?: boolean; reconciliationRequired?: boolean };
  assert.equal(response.status, 500);
  assert.equal(calls.uploads.length, 1);
  assert.equal(calls.removes[0].paths[0], calls.uploads[0].path);
  assert.equal(body.metadataRemoved, true);
  assert.equal(body.objectRemoved, true);
  assert.equal(body.reconciliationRequired, false);
  assert.deepEqual(revalidated, []);
  assert.ok(!JSON.stringify(body).includes('secret db error'));
  assert.ok(!JSON.stringify(body).includes(String(calls.uploads[0].path)));
});
