import test from 'node:test';
import assert from 'node:assert/strict';
import type { SupabaseClient } from '@supabase/supabase-js';
import { removeStorageObject, reconcileAssetCleanup, reserveAssetUpload } from '../../src/lib/admin/asset-cleanup.ts';
import { handleAssetCleanup } from '../../src/lib/admin/asset-upload.ts';

const path = 'image/00000000-0000-0000-0000-000000000123/00000000-0000-0000-0000-000000000456.png';
const id = '00000000-0000-0000-0000-000000000123';

function fake(options: {
  prepare?: unknown; reserve?: unknown; complete?: unknown; rpcError?: boolean;
  removeError?: boolean; exists?: boolean; throwReadback?: boolean;
  rows?: unknown; queryError?: boolean;
} = {}) {
  const events: string[] = [];
  const supabase = {
    async rpc(name: string) {
      events.push(name);
      const data = name === 'prepare_asset_object_cleanup' ? options.prepare ?? true
        : name === 'reserve_asset_object_upload' ? options.reserve ?? true
          : name === 'complete_asset_object_cleanup' ? options.complete ?? true : 0;
      return { data, error: options.rpcError ? { message: 'private rpc failure' } : null };
    },
    from(table: string) {
      assert.equal(table, 'asset_object_lifecycle');
      const query = {
        select() { return query; }, eq() { return query; }, is() { return query; },
        order() { return query; },
        limit(value: number) { assert.equal(value, 11); return query; },
        then(resolve: (value: unknown) => void) {
          resolve({ data: options.rows ?? [{ storage_path: path }], error: options.queryError ? { message: 'private query error' } : null });
        },
      };
      return query;
    },
    storage: {
      from(bucket: string) {
        assert.equal(bucket, 'admin-assets');
        return {
          async remove() { events.push('remove'); return { error: options.removeError ? { message: 'private remove failure' } : null }; },
          async exists() {
            events.push('exists');
            if (options.throwReadback) throw new Error('private readback error');
            return { data: options.exists ?? false, error: null };
          },
        };
      },
    },
  } as unknown as SupabaseClient;
  return { supabase, events };
}

test('upload reservation must be durably acknowledged before object creation is allowed', async () => {
  assert.equal(await reserveAssetUpload(fake().supabase, id, path), true);
  for (const options of [{ reserve: false }, { reserve: 'true' }, { rpcError: true }]) {
    assert.equal(await reserveAssetUpload(fake(options).supabase, id, path), false);
  }
  assert.equal(await reserveAssetUpload(fake().supabase, id, '../unrelated'), false);
});

test('cleanup cannot touch Storage without verified database retirement', async () => {
  for (const options of [{ prepare: false }, { prepare: 'true' }, { rpcError: true }]) {
    const { supabase, events } = fake(options);
    assert.equal(await removeStorageObject(supabase, path), false);
    assert.equal(events.includes('remove'), false);
  }
});

test('cleanup acknowledges durable completion only after actual absence', async () => {
  const { supabase, events } = fake();
  assert.equal(await removeStorageObject(supabase, path), true);
  assert.deepEqual(events, ['prepare_asset_object_cleanup', 'remove', 'exists', 'complete_asset_object_cleanup']);
  for (const options of [{ removeError: true }, { exists: true }, { throwReadback: true }]) {
    const result = fake(options);
    assert.equal(await removeStorageObject(result.supabase, path), false);
    assert.equal(result.events.includes('complete_asset_object_cleanup'), false);
  }
  assert.equal(await removeStorageObject(fake({ complete: false }).supabase, path), false);
});

test('persistent queue replay is bounded and returns only safe counts', async () => {
  const result = await reconcileAssetCleanup(fake({ rows: Array.from({ length: 11 }, () => ({ storage_path: path })) }).supabase);
  assert.deepEqual(result, { processed: 10, completed: 10, failed: 0, hasMore: true });
  assert.ok(!JSON.stringify(result).includes(path));
  assert.deepEqual(await reconcileAssetCleanup(fake({ rows: [] }).supabase), { processed: 0, completed: 0, failed: 0, hasMore: false });
  assert.deepEqual(await reconcileAssetCleanup(fake({ removeError: true }).supabase), { processed: 1, completed: 0, failed: 1, hasMore: false });
});

test('persistent queue rejects malformed rows and failed reads without removing anything', async () => {
  for (const options of [{ rows: {} }, { rows: [{ storage_path: '../unsafe' }] }, { rows: [{}] }, { queryError: true }, { rpcError: true }]) {
    const { supabase, events } = fake(options);
    await assert.rejects(reconcileAssetCleanup(supabase));
    assert.equal(events.includes('remove'), false);
  }
});

test('cleanup endpoint independently checks admin, origin and rejects caller-controlled jobs', async () => {
  const { supabase, events } = fake({ rows: [] });
  const deps = {
    async createSupabaseServerClient() { return supabase; },
    async requireAdmin() { return { id, isActive: true, createdAt: '2026-12-15' }; },
    revalidatePath() { assert.fail('retired object cleanup must not mutate public content'); },
  };
  const url = 'http://127.0.0.1/api/admin/assets/cleanup';
  const denied = { ...deps, async requireAdmin(): Promise<never> { throw new Error('denied'); } };
  assert.equal((await handleAssetCleanup(new Request(url, { method: 'POST' }), denied)).status, 403);
  assert.equal((await handleAssetCleanup(new Request(url, { method: 'POST', headers: { origin: 'https://evil.example' } }), deps)).status, 403);
  assert.equal(events.length, 0);
  for (const request of [
    new Request(`${url}?path=unrelated`, { method: 'POST' }),
    new Request(url, { method: 'POST', body: JSON.stringify({ storage_path: path }) }),
  ]) {
    assert.equal((await handleAssetCleanup(request, deps)).status, 400);
  }
  assert.equal(events.length, 0);
  const response = await handleAssetCleanup(new Request(url, { method: 'POST' }), deps);
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('cache-control'), 'no-store');
  assert.deepEqual(await response.json(), { processed: 0, completed: 0, failed: 0, hasMore: false });
  const emptyStream = new ReadableStream<Uint8Array>({ start(controller) { controller.close(); } });
  const streamed = new Request(url, { method: 'POST', body: emptyStream, duplex: 'half' } as RequestInit);
  assert.equal((await handleAssetCleanup(streamed, deps)).status, 200);
});

test('cleanup endpoint reports retryable partial failure without private paths or internal errors', async () => {
  for (const options of [{ removeError: true }, { queryError: true }]) {
    const { supabase } = fake(options);
    const response = await handleAssetCleanup(new Request('http://127.0.0.1/api/admin/assets/cleanup', { method: 'POST' }), {
      async createSupabaseServerClient() { return supabase; },
      async requireAdmin() { return { id, isActive: true, createdAt: '2026-12-15' }; },
      revalidatePath() {},
    });
    assert.equal(response.status, 500);
    const body = JSON.stringify(await response.json());
    assert.ok(!body.includes(path));
    assert.ok(!body.includes('private'));
    assert.ok(body.includes('retry required'));
  }
});
