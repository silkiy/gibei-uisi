import test from 'node:test';
import assert from 'node:assert/strict';
import type { SupabaseClient } from '@supabase/supabase-js';
import { handleAssetReplace } from '../../src/lib/admin/legacy-asset-upload.ts';
import { handleAssetDelete, removeStorageObject } from '../../src/lib/admin/asset-upload.ts';

const PNG = Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
const id = '00000000-0000-0000-0000-000000000123';
const otherId = '00000000-0000-0000-0000-000000000999';
const oldPath = `image/${id}/original.png`;

function currentAsset() {
  return {
    id,
    kind: 'image',
    mime: 'image/png',
    size_bytes: 1234,
    storage_path: oldPath,
    bucket: 'admin-assets',
    width: 100,
    height: 100,
    alt: 'Foto lama',
    caption: null,
    title: null,
    is_public: true,
    created_at: '2026-12-11T00:00:00.000Z',
    updated_at: '2026-12-11T00:00:00.000Z',
    owner_admin_id: 'admin-id',
  };
}

function makeManageSupabase(options: {
  asset?: Record<string, unknown> | null;
  assetError?: boolean;
  references?: Record<string, string[]>;
  referenceErrorTable?: string;
  failUpdate?: boolean;
  noOpUpdate?: boolean;
  wrongReturnedRow?: boolean;
  failUpload?: boolean;
  failDelete?: boolean;
  noOpDelete?: boolean;
  failRemove?: boolean;
} = {}) {
  let asset = options.asset === undefined ? currentAsset() : options.asset;
  const calls = {
    uploads: [] as Array<{ path: string; options: unknown; body: unknown }>,
    updates: [] as Array<Record<string, unknown>>,
    removes: [] as Array<string[]>,
    deletes: [] as string[],
  };
  const references = options.references ?? {};

  function referenceQuery(table: string) {
    return {
      select() {
        return {
          eq(column: string, _value: unknown) {
            void _value;
            const resultRows = async () => {
              if (table === 'members' && column === 'photo_asset_id') return references.members ?? [];
              if (table === 'research' && column === 'file_asset_id') return references.researchFile ?? [];
              if (table === 'research' && column === 'cover_asset_id') return references.researchCover ?? [];
              if (table === 'documentation' && column === 'image_asset_id') return references.documentation ?? [];
              if (table === 'documentation' && column === 'image_path') return references.documentationImagePath ?? [];
              return [];
            };
            return {
              async then(resolve: (value: { data: Array<{ id: string }> | null; error: { message: string } | null }) => void) {
                if (options.referenceErrorTable === table) return resolve({ data: null, error: { message: 'nope' } });
                const ids = await resultRows();
                resolve({ data: ids.map((referenceId) => ({ id: referenceId })), error: null });
              },
            };
          },
        };
      },
    };
  }

  const supabase = {
    async rpc() { return { data: true, error: null }; },
    from(table: string) {
      if (table === 'members' || table === 'research' || table === 'documentation') return referenceQuery(table);
      if (table !== 'assets') throw new Error(`Unexpected table ${table}`);
      return {
        select(_columns: string) {
          void _columns;
          return {
            eq(column: string, value: unknown) {
              if (column === 'id') {
                return {
                  async maybeSingle() {
                    if (options.assetError) return { data: null, error: { message: 'secret' } };
                    return { data: asset, error: null };
                  },
                };
              }
              if (column === 'storage_path') {
                return {
                  async then(resolve: (value: { data: Array<{ id: string }>; error: null }) => void) {
                    if (options.referenceErrorTable === 'assets') return resolve({ data: [], error: null });
                    const aliases = references.storageAliases ?? [];
                    const matching = asset ? aliases : [];
                    void value;
                    resolve({ data: matching.map((aliasId) => ({ id: aliasId })), error: null });
                  },
                };
              }
              throw new Error(`Unexpected equals ${column} ${String(value)}`);
            },
          };
        },
        update(values: Record<string, unknown>) {
          calls.updates.push(values);
          const filters = new Map<string, unknown>();
          const query = {
            eq(column: string, value: unknown) { filters.set(column, value); return query; },
            select(_columns: string) {
              void _columns;
              return {
                async maybeSingle() {
                  if (options.failUpdate) return { data: null, error: { message: 'secret update error' } };
                  if (options.noOpUpdate) return { data: null, error: null };
                  const current = asset;
                  const matches = current &&
                    filters.get('id') === current.id &&
                    filters.get('kind') === current.kind &&
                    filters.get('storage_path') === current.storage_path;
                  if (!matches) return { data: null, error: null };
                  asset = { ...current, ...values, updated_at: '2026-12-11T00:01:00.000Z' };
                  return {
                    data: {
                      id: options.wrongReturnedRow ? otherId : current.id,
                      kind: options.wrongReturnedRow ? 'document' : current.kind,
                      storage_path: options.wrongReturnedRow ? 'document/wrong' : values.storage_path ?? current.storage_path,
                    },
                    error: null,
                  };
                },
              };
            },
          };
          return query;
        },
        delete() {
          calls.deletes.push(id);
          const filters = new Map<string, unknown>();
          const query = {
            eq(column: string, value: unknown) { filters.set(column, value); return query; },
            select(_columns: string) {
              void _columns;
              return {
                async maybeSingle() {
                  if (options.failDelete) return { data: null, error: { message: 'secret delete error' } };
                  if (options.noOpDelete) return { data: null, error: null };
                  const current = asset;
                  const matches = current &&
                    filters.get('id') === current.id &&
                    filters.get('kind') === current.kind &&
                    filters.get('storage_path') === current.storage_path;
                  if (!matches) return { data: null, error: null };
                  const deletedId = current.id;
                  asset = null;
                  return { data: { id: deletedId }, error: null };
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
        assert.equal(bucket, 'admin-assets');
        return {
          async upload(path: string, body: unknown, uploadOptions: unknown) {
            calls.uploads.push({ path, body, options: uploadOptions });
            return options.failUpload ? { data: null, error: { message: 'secret upload error' } } : { data: { path }, error: null };
          },
          async remove(paths: string[]) {
            calls.removes.push(paths);
            return options.failRemove ? { data: null, error: { message: 'secret remove error' } } : { data: [], error: null };
          },
          async exists() { return { data: false, error: null }; },
        };
      },
    },
  } as unknown as SupabaseClient;
  return { supabase, calls, getAsset: () => asset };
}

function makeRequest(formData: FormData, method = 'PUT', headers: Record<string, string> = {}): Request {
  return new Request(`http://127.0.0.1/api/admin/assets/${id}`, { method, body: formData, headers });
}

function replaceForm(): FormData {
  const formData = new FormData();
  formData.append('file', new File([PNG as BlobPart], 'replacement.png', { type: 'image/png' }));
  formData.append('alt', 'Foto baru');
  formData.append('caption', 'Keterangan baru');
  formData.append('title', 'Judul baru');
  return formData;
}

function makeDeps(supabase: SupabaseClient, revalidated: string[] = [], adminError = false) {
  return {
    async requireAdmin() {
      if (adminError) throw new Error('denied');
      return { id: 'admin-id', isActive: true, createdAt: '2026-12-11T00:00:00.000Z' };
    },
    async createSupabaseServerClient() { return supabase; },
    revalidatePath(path: string, type?: 'page') {
      if (path === '/publikasi/[id]') assert.equal(type, 'page');
      revalidated.push(path);
    },
  };
}

test('safe replace checks references + kind + strict keys; preserves id + kind + safe replacement; removes old only after DB update', async () => {
  const { supabase, calls } = makeManageSupabase({ references: { members: ['mem-1'], researchFile: ['res-1'] } });
  const revalidated: string[] = [];
  const response = await handleAssetReplace(makeRequest(replaceForm()), id, makeDeps(supabase, revalidated));
  assert.equal(response.status, 200);
  const body = await response.json() as Record<string, unknown>;
  assert.equal(body.id, id);
  assert.equal(body.kind, 'image');
  assert.equal(body.mime, 'image/png');
  assert.equal(body.alt, 'Foto baru');
  assert.equal(body.caption, 'Keterangan baru');
  assert.equal(body.title, 'Judul baru');
  assert.equal('storage_path' in body, false);
  assert.equal('storagePath' in body, false);
  assert.equal('bucket' in body, false);
  assert.equal('owner_admin_id' in body, false);
  assert.equal(calls.uploads.length, 1);
  assert.match(String(calls.uploads[0].path), new RegExp(`^image/${id}/[0-9a-f-]{36}\\.png$`, 'i'));
  assert.notEqual(calls.uploads[0].path, oldPath);
  assert.deepEqual(calls.uploads[0].options, { contentType: 'image/png', upsert: false });
  const update = calls.updates[0];
  assert.ok(update);
  assert.equal(update.id, undefined);
  assert.equal(update.kind, undefined);
  assert.equal(update.owner_admin_id, undefined);
  assert.equal(update.is_public, undefined);
  assert.equal(update.created_at, undefined);
  assert.equal(update.storage_path, calls.uploads[0].path);
  assert.equal(update.mime, 'image/png');
  assert.equal(update.alt, 'Foto baru');
  assert.equal(update.caption, 'Keterangan baru');
  assert.equal(update.title, 'Judul baru');
  assert.equal(update.size_bytes, PNG.byteLength);
  assert.deepEqual(calls.removes, [[oldPath]]);
  assert.deepEqual(revalidated, ['/', '/publikasi/[id]']);
});

test('replace rejects unknown keys + kind/client server fields + invalid + oversized + SVG/HTML/exec + wrong kind + unsafe names', async () => {
  const { supabase, calls } = makeManageSupabase();
  for (const key of ['id', 'kind', 'mime', 'storage_path', 'bucket', 'owner_admin_id', 'is_admin', 'is_public', 'status', 'role', 'created_at', 'updated_at', 'unknown']) {
    const data = replaceForm();
    data.append(key, 'x');
    const response = await handleAssetReplace(makeRequest(data), id, makeDeps(supabase));
    assert.equal(response.status, 400, key);
  }
  for (const patch of [
    { name: 'x.svg', type: 'image/svg+xml', bytes: new TextEncoder().encode('<svg></svg>') },
    { name: 'x.html', type: 'text/html', bytes: new TextEncoder().encode('<html></html>') },
    { name: 'x.exe', type: 'application/octet-stream', bytes: Uint8Array.from([0x4d, 0x5a, 0x90, 0]) },
    { name: 'x.png', type: 'image/jpeg', bytes: PNG },
    { name: 'x.png', type: 'image/png', bytes: new TextEncoder().encode('<svg></svg>') },
    { name: '../x.png', type: 'image/png', bytes: PNG },
    { name: 'x.docx', type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', bytes: PNG },
  ]) {
    const data = replaceForm();
    data.set('file', new File([patch.bytes as BlobPart], patch.name, { type: patch.type }));
    const response = await handleAssetReplace(makeRequest(data), id, makeDeps(supabase));
    assert.equal(response.status, 400, JSON.stringify(patch));
  }
  assert.equal(calls.uploads.length, 0);
  assert.equal(calls.updates.length, 0);
});

test('replace oversized + invalid id + unauthenticated + not found + storage conflict + query error fail safe', async () => {
  const { supabase } = makeManageSupabase();
  const oversized = replaceForm();
  const big = new Uint8Array(5 * 1024 * 1024 + 1);
  big.set(PNG.slice(0, PNG.length));
  oversized.set('file', new File([big as BlobPart], 'x.png', { type: 'image/png' }));
  assert.equal((await handleAssetReplace(makeRequest(oversized), id, makeDeps(supabase))).status, 413);
  assert.equal((await handleAssetReplace(makeRequest(replaceForm()), '../x', makeDeps(supabase))).status, 400);
  assert.equal((await handleAssetReplace(makeRequest(replaceForm()), id, makeDeps(supabase, [], true))).status, 403);
  assert.equal((await handleAssetReplace(makeRequest(replaceForm()), id, makeDeps(makeManageSupabase({ asset: null }).supabase))).status, 404);
  assert.equal((await handleAssetReplace(makeRequest(replaceForm()), id, makeDeps(makeManageSupabase({ references: { storageAliases: [otherId] } }).supabase))).status, 409);
  assert.equal((await handleAssetReplace(makeRequest(replaceForm()), id, makeDeps(makeManageSupabase({ referenceErrorTable: 'members' }).supabase))).status, 500);
});

test('same-origin checks reject cross-site replace + delete before mutation', async () => {
  const { supabase, calls } = makeManageSupabase();
  const replaceResponse = await handleAssetReplace(makeRequest(replaceForm(), 'PUT', { origin: 'https://evil.example' }), id, makeDeps(supabase));
  assert.equal(replaceResponse.status, 403);
  const deleteResponse = await handleAssetDelete(
    new Request('http://127.0.0.1/api/admin/assets', { method: 'DELETE', headers: { origin: 'https://evil.example' } }),
    id,
    makeDeps(supabase),
  );
  assert.equal(deleteResponse.status, 403);
  assert.equal(calls.uploads.length, 0);
  assert.equal(calls.updates.length, 0);
  assert.equal(calls.deletes.length, 0);
  assert.equal(calls.removes.length, 0);
});

test('canonical lowercase UUID + case-insensitive returned ids + generated ids work for replace + delete', async () => {
  const replaceUppercase = makeManageSupabase();
  const replaceUppercaseResponse = await handleAssetReplace(makeRequest(replaceForm()), id.toUpperCase(), makeDeps(replaceUppercase.supabase));
  assert.equal(replaceUppercaseResponse.status, 200);
  assert.ok(replaceUppercase.calls.uploads[0].path.includes(`/${id}/`));
  assert.ok(replaceUppercase.calls.removes.flat().includes(oldPath));

  const deleteUppercase = makeManageSupabase();
  const deleteResponse = await handleAssetDelete(new Request('http://127.0.0.1', { method: 'DELETE' }), id.toUpperCase(), makeDeps(deleteUppercase.supabase));
  assert.equal(deleteResponse.status, 200);
});

test('partial replace upload failure removes only new generated object; DB failure removes new + keeps old + no revalidation', async () => {
  const uploadFailed = makeManageSupabase({ failUpload: true });
  const uploadResponse = await handleAssetReplace(makeRequest(replaceForm()), id, makeDeps(uploadFailed.supabase));
  assert.equal(uploadResponse.status, 500);
  assert.equal(uploadFailed.calls.uploads.length, 1);
  assert.deepEqual(uploadFailed.calls.removes, [[String(uploadFailed.calls.uploads[0].path)]]);
  assert.equal(uploadFailed.getAsset()?.storage_path, oldPath);

  const updateFailed = makeManageSupabase({ failUpdate: true });
  const revalidated: string[] = [];
  const updateResponse = await handleAssetReplace(makeRequest(replaceForm()), id, makeDeps(updateFailed.supabase, revalidated));
  assert.equal(updateResponse.status, 500);
  assert.equal(updateFailed.calls.uploads.length, 1);
  assert.deepEqual(updateFailed.calls.removes, [[String(updateFailed.calls.uploads[0].path)]]);
  assert.equal(updateFailed.calls.removes.flat().includes(oldPath), false);
  assert.equal(updateFailed.getAsset()?.storage_path, oldPath);
  assert.deepEqual(revalidated, []);
  const errorBody = await updateResponse.json() as { error?: string };
  assert.ok(!JSON.stringify(errorBody).includes('secret update error'));
  assert.ok(!JSON.stringify(errorBody).includes(String(updateFailed.calls.uploads[0].path)));
});

test('partial replace old-object cleanup failure is reported + DB uses new valid object + revalidate', async () => {
  const { supabase, calls } = makeManageSupabase({ failRemove: true });
  const response = await handleAssetReplace(makeRequest(replaceForm()), id, makeDeps(supabase));
  assert.equal(response.status, 500);
  assert.equal(calls.updates.length, 1);
  assert.deepEqual(calls.removes, [[oldPath]]);
  assert.ok(!calls.removes.flat().includes(String(calls.uploads[0].path)));
  const body = await response.json() as { error?: string };
  assert.equal(body.error, 'Asset replacement applied; old object cleanup failed.');
});

test('safe delete blocks referenced + draft + published + storage refs; unreferenced removes generated DB + object + revalidate; partial failure reported', async () => {
  for (const reference of ['members', 'researchFile', 'researchCover', 'documentation', 'storageAliases']) {
    const { supabase, calls } = makeManageSupabase({ references: { [reference]: [otherId] } });
    const response = await handleAssetDelete(new Request('http://127.0.0.1', { method: 'DELETE' }), id, makeDeps(supabase));
    assert.equal(response.status, 409, reference);
    const body = await response.json() as { references?: Record<string, number>; error?: string };
    assert.ok(body.references);
    assert.ok(body.references.total >= 1);
    assert.equal(calls.deletes.length, 0);
    assert.equal(calls.removes.length, 0);
    assert.ok(!JSON.stringify(body).includes(oldPath));
    assert.ok(!JSON.stringify(body).includes(otherId));
  }

  const { supabase, calls } = makeManageSupabase();
  const revalidated: string[] = [];
  const response = await handleAssetDelete(new Request('http://127.0.0.1', { method: 'DELETE' }), id, makeDeps(supabase, revalidated));
  assert.equal(response.status, 200);
  assert.deepEqual(calls.deletes, [id]);
  assert.deepEqual(calls.removes, [[oldPath]]);
  assert.deepEqual(revalidated, ['/', '/publikasi/[id]']);

  const deleteFailed = makeManageSupabase({ failDelete: true });
  const deleteResponse = await handleAssetDelete(new Request('http://127.0.0.1', { method: 'DELETE' }), id, makeDeps(deleteFailed.supabase));
  assert.equal(deleteResponse.status, 500);
  assert.equal(deleteFailed.calls.removes.length, 0);
  assert.ok(!JSON.stringify(await deleteResponse.json()).includes('secret delete error'));

  const removeFailed = makeManageSupabase({ failRemove: true });
  const removeResponse = await handleAssetDelete(new Request('http://127.0.0.1', { method: 'DELETE' }), id, makeDeps(removeFailed.supabase));
  assert.equal(removeResponse.status, 500);
  assert.deepEqual(removeFailed.calls.deletes, [id]);
  assert.deepEqual(removeFailed.calls.removes, [[oldPath]]);
  const removeError = await removeResponse.json() as { error?: string; metadataRemoved?: boolean; objectRemoved?: boolean };
  assert.equal(removeError.metadataRemoved, true);
  assert.equal(removeError.objectRemoved, false);
  assert.ok(!JSON.stringify(removeError).includes(oldPath));
});

test('removeStorageObject verifies actual absence + rejects no-op + mismatch + remove + readback errors', async () => {
  function makeStorageSupabase(removeResult: { data: unknown; error: unknown }, existsResult: { data: boolean; error: unknown }) {
    return {
      async rpc() { return { data: true, error: null }; },
      storage: {
        from() {
          return {
            async remove() { return removeResult; },
            async exists() { return existsResult; },
          };
        },
      },
    } as unknown as SupabaseClient;
  }
  const safePath = 'image/00000000-0000-0000-0000-000000000123/00000000-0000-0000-0000-000000000999.png';
  assert.equal(await removeStorageObject(makeStorageSupabase({ data: [], error: null }, { data: false, error: null }), safePath), true);
  assert.equal(await removeStorageObject(makeStorageSupabase({ data: [], error: null }, { data: true, error: null }), safePath), false);
  assert.equal(await removeStorageObject(makeStorageSupabase({ data: [], error: null }, { data: false, error: { message: 'x' } }), safePath), true); // Supabase `NoSuchKey` + `data=false`
  assert.equal(await removeStorageObject(makeStorageSupabase({ data: null, error: { message: 'x' } }, { data: false, error: null }), safePath), false);
  assert.equal(await removeStorageObject(makeStorageSupabase({ data: [], error: null }, { data: false, error: null }), '../x'), false);
});

test('replace checks documentation.image_path references + doc + image combination + cannot remove old on match', async () => {
  for (const references of [
    { documentationImagePath: [otherId] },
    { documentationImagePath: [otherId], documentation: [otherId] },
  ]) {
    const { supabase, calls } = makeManageSupabase({ references });
    const response = await handleAssetReplace(makeRequest(replaceForm()), id, makeDeps(supabase));
    assert.equal(response.status, 409);
    assert.equal(calls.uploads.length, 0);
    assert.equal(calls.updates.length, 0);
    assert.equal(calls.removes.length, 0);
  }
});

test('replace + delete no-op + mismatched returned rows never remove current + no false success', async () => {
  for (const option of ['noOpUpdate', 'failUpdate'] as const) {
    const failed = makeManageSupabase({ [option]: true });
    const response = await handleAssetReplace(makeRequest(replaceForm()), id, makeDeps(failed.supabase));
    assert.equal(response.status, 500, option);
    assert.ok(!failed.calls.removes.flat().includes(oldPath), option);
    assert.equal(failed.calls.uploads.length, 1, option);
    assert.deepEqual(failed.calls.removes, [[String(failed.calls.uploads[0].path)]], option);
    assert.equal(failed.getAsset()?.storage_path, oldPath, option);
  }

  const mismatched = makeManageSupabase({ wrongReturnedRow: true });
  const mismatchedResponse = await handleAssetReplace(makeRequest(replaceForm()), id, makeDeps(mismatched.supabase));
  const mismatchedBody = await mismatchedResponse.json() as { applied?: boolean; reconciliationRequired?: boolean };
  const appliedStoragePath = mismatched.getAsset()?.storage_path;
  assert.equal(mismatchedResponse.status, 500);
  assert.equal(mismatchedBody.applied, true);
  assert.equal(mismatchedBody.reconciliationRequired, true);
  assert.ok(appliedStoragePath && appliedStoragePath !== oldPath);
  assert.ok(!mismatched.calls.removes.flat().includes(oldPath));
  assert.ok(!mismatched.calls.removes.flat().includes(String(appliedStoragePath)));
  assert.equal(appliedStoragePath, mismatched.calls.uploads[0].path);

  const noOpDelete = makeManageSupabase({ noOpDelete: true });
  const deleteResponse = await handleAssetDelete(new Request('http://127.0.0.1', { method: 'DELETE' }), id, makeDeps(noOpDelete.supabase));
  assert.equal(deleteResponse.status, 500);
  assert.equal(noOpDelete.getAsset()?.storage_path, oldPath);
  assert.equal(noOpDelete.calls.removes.length, 0);
});

test('same-origin replace + delete rejects forwarded host spoof + scheme mismatch', async () => {
  const { supabase, calls } = makeManageSupabase();
  const spoofedReplace = makeRequest(replaceForm(), 'PUT', { origin: 'https://evil.example' });
  spoofedReplace.headers.set('x-forwarded-host', 'evil.example');
  spoofedReplace.headers.set('x-forwarded-proto', 'https');
  assert.equal((await handleAssetReplace(spoofedReplace, id, makeDeps(supabase))).status, 403);
  assert.equal((await handleAssetReplace(makeRequest(replaceForm(), 'PUT', { origin: 'https://127.0.0.1' }), id, makeDeps(supabase))).status, 403);
  assert.equal(calls.uploads.length, 0);
});
