import test from 'node:test';
import assert from 'node:assert/strict';
import type { SupabaseClient } from '@supabase/supabase-js';
import { serveAsset, isSafeAssetMetadata } from '../../src/lib/admin/assets.ts';

const assetId = '00000000-0000-0000-0000-000000000123';
const asset = {
  id: assetId,
  kind: 'image',
  mime: 'image/png',
  sizeBytes: 1234,
  storagePath: `members/${assetId}.png`,
  bucket: 'admin-assets',
  alt: 'Foto anggota',
  caption: null,
  title: null,
  isPublic: true,
  width: 100,
  height: 100,
  createdAt: '2026-12-11T00:00:00.000Z',
} as const;

function makeSupabase(options?: {
  asset?: Record<string, unknown> | null;
  assetError?: { message: string } | null;
  references?: Partial<Record<'members' | 'researchFile' | 'researchCover' | 'documentation', boolean>>;
  referenceError?: { message: string } | null;
  referenceCount?: number;
  signedUrl?: string | null;
  signedError?: { message: string } | null;
}) {
  const calls = { tables: [] as string[] };

  const supabase = {
    from(table: string) {
      calls.tables.push(table);
      let limit: number | undefined;
      const query = {
        select() { return query; },
        eq() { return query; },
        or() { return query; },
        limit(value: number) { limit = value; return query; },
        async maybeSingle() {
          if (table === 'assets') return { data: options?.asset === undefined ? asset : options.asset, error: options?.assetError ?? null };
          const references = options?.references ?? {};
          const hasReference = table === 'members'
            ? references.members
            : table === 'research'
              ? references.researchFile || references.researchCover
              : references.documentation;
          if (hasReference && Math.min(options?.referenceCount ?? 1, limit ?? Infinity) > 1) {
            return { data: null, error: { message: 'JSON object requested, multiple rows returned' } };
          }
          return { data: hasReference ? { id: 'ref' } : null, error: options?.referenceError ?? null };
        },
      };
      return query;
    },
    storage: {
      from() {
        return {
          async createSignedUrl() {
            return {
              data: options?.signedUrl === null ? null : { signedUrl: options?.signedUrl ?? 'https://storage.invalid/signed/secret' },
              error: options?.signedError ?? null,
            };
          },
        };
      },
    },
  } as unknown as SupabaseClient;

  return { supabase, calls };
}

const okFetch = async () => new Response(new Uint8Array([1, 2, 3]), { status: 200 });

test('isSafeAssetMetadata verifies metadata + safe path + allowed kind/mime + public safe field', () => {
  assert.equal(isSafeAssetMetadata(asset), true);
  for (const patch of [
    { storagePath: '../secret' },
    { storagePath: '/etc/passwd' },
    { storagePath: 'a\\b' },
    { storagePath: 'https://evil/x' },
    { bucket: 'public' },
    { kind: 'svg' },
    { mime: 'image/svg+xml' },
    { kind: 'image', mime: 'application/pdf' },
  ]) {
    assert.equal(isSafeAssetMetadata({ ...asset, ...patch }), false, JSON.stringify(patch));
  }
  assert.equal(isSafeAssetMetadata({ ...asset, mime: 'image/jpeg' }), true);
  assert.equal(isSafeAssetMetadata({ ...asset, sizeBytes: 0 }), false);
  assert.equal(isSafeAssetMetadata({ ...asset, sizeBytes: -1 }), false);
  assert.equal(isSafeAssetMetadata({ ...asset, alt: 'x'.repeat(501) }), false);
  assert.equal(isSafeAssetMetadata({ ...asset, caption: 'x'.repeat(1001) }), false);
  assert.equal(isSafeAssetMetadata({ ...asset, title: 'x'.repeat(256) }), false);
  assert.equal(isSafeAssetMetadata({ ...asset, isPublic: 'yes' }), false);
});

test('anonymous public serving requires is_public + any published reference', async () => {
  const { supabase } = makeSupabase({ references: { members: true } });
  const response = await serveAsset(supabase, assetId, { isAdmin: false, fetchImpl: okFetch });
  assert.ok(response);
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('content-type'), 'image/png');
  assert.equal(response.headers.get('x-content-type-options'), 'nosniff');
  assert.equal(response.headers.get('cache-control'), 'no-store');
  assert.equal(response.headers.get('content-disposition'), 'inline');
  const body = Buffer.from(await response.arrayBuffer()).toString('hex');
  assert.equal(body, '010203');
  assert.ok(!body.includes('signed'));
});

test('public serving rejects draft/unreferenced/private + reference errors', async () => {
  for (const options of [
    { asset: { ...asset, isPublic: false }, references: { members: true } },
    { references: {} },
    { asset: { ...asset, isPublic: true }, references: { members: true }, referenceError: { message: 'nope' } },
  ]) {
    const { supabase } = makeSupabase(options);
    assert.equal(await serveAsset(supabase, assetId, { isAdmin: false, fetchImpl: okFetch }), null);
  }
});

test('references can come from research file/cover + documentation + published only', async () => {
  for (const references of [
    { researchFile: true },
    { researchCover: true },
    { documentation: true },
    { members: true, researchFile: false },
  ]) {
    const { supabase } = makeSupabase({ references });
    assert.ok(await serveAsset(supabase, assetId, { isAdmin: false, fetchImpl: okFetch }));
  }
});

test('multiple published references do not prevent public asset serving', async () => {
  for (const references of [{ members: true }, { researchFile: true }, { researchCover: true }, { documentation: true }]) {
    const { supabase } = makeSupabase({ references, referenceCount: 2 });
    const response = await serveAsset(supabase, assetId, { fetchImpl: okFetch });
    assert.equal(response?.status, 200, JSON.stringify(references));
  }
});

test('admin can access private + unreferenced safe asset; admin query skips reference checks', async () => {
  const { supabase, calls } = makeSupabase({ asset: { ...asset, isPublic: false } });
  const response = await serveAsset(supabase, assetId, { isAdmin: true, fetchImpl: okFetch });
  assert.ok(response);
  assert.equal(response.headers.get('cache-control'), 'no-store');
  assert.deepEqual(calls.tables, ['assets']);
});

test('rejects invalid id + unsafe asset + asset query error + storage error + upstream error', async () => {
  const invalid = makeSupabase();
  assert.equal(await serveAsset(invalid.supabase, '../x', { fetchImpl: okFetch }), null);
  assert.deepEqual(invalid.calls.tables, []);

  const invalidAsset = makeSupabase({ asset: { ...asset, storagePath: '../x' } });
  assert.equal(await serveAsset(invalidAsset.supabase, assetId, { fetchImpl: okFetch }), null);

  const assetError = makeSupabase({ assetError: { message: 'secret' } });
  assert.equal(await serveAsset(assetError.supabase, assetId, { fetchImpl: okFetch }), null);

  const storageError = makeSupabase({ references: { members: true }, signedError: { message: 'secret' } });
  assert.equal(await serveAsset(storageError.supabase, assetId, { fetchImpl: okFetch }), null);

  const noSigned = makeSupabase({ references: { members: true }, signedUrl: null });
  assert.equal(await serveAsset(noSigned.supabase, assetId, { fetchImpl: okFetch }), null);

  const upstream = makeSupabase({ references: { members: true } });
  assert.equal(
    await serveAsset(upstream.supabase, assetId, { fetchImpl: async () => new Response(null, { status: 403 }) }),
    null,
  );
});

test('unsafe bucket/mime/kind + non-image + document kinds are handled safely', async () => {
  assert.equal(isSafeAssetMetadata({ ...asset, kind: 'pdf', mime: 'application/pdf', alt: '' }), true);
  assert.equal(isSafeAssetMetadata({ ...asset, kind: 'slide', mime: 'application/vnd.ms-powerpoint' }), true);
  assert.equal(isSafeAssetMetadata({ ...asset, kind: 'document', mime: 'text/plain' }), true);
  assert.equal(isSafeAssetMetadata({ ...asset, kind: 'image', mime: 'image/jpeg' }), true);
});
