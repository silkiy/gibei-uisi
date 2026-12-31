import assert from 'node:assert/strict';
import test from 'node:test';
import type { SupabaseClient } from '@supabase/supabase-js';
import { handleUploadIntent, handleUploadFinalize } from '../../src/lib/admin/upload-intent-handlers.ts';

const request = (body: unknown, origin = 'http://127.0.0.1') => new Request('http://127.0.0.1/api/admin/assets/intents', {
  method: 'POST', headers: { 'content-type': 'application/json', origin }, body: JSON.stringify(body),
});
const deps = {
  async requireAdmin() { return { id: '00000000-0000-4000-8000-000000000001', isActive: true, createdAt: '2026-01-01' }; },
  async createSupabaseServerClient() { throw new Error('must not access provider'); },
  revalidatePath() {}, supabaseUrl: 'http://127.0.0.1:55421',
};
test('direct upload endpoints reject cross-origin before provider access', async () => {
  for (const handler of [handleUploadIntent, handleUploadFinalize]) {
    assert.equal((await handler(request({}, 'https://evil.example'), deps)).status, 403);
  }
});
test('direct upload endpoints deny anonymous requests before reading any body', async () => {
  for (const handler of [handleUploadIntent, handleUploadFinalize]) {
    const r = request({}); let consumed = false;
    Object.defineProperty(r, 'body', { get() { consumed = true; throw new Error('body touched'); } });
    const response = await handler(r, deps);
    assert.equal(response.status, 403);
    assert.equal(consumed, false);
    assert.equal(response.headers.get('cache-control'), 'no-store');
  }
});
test('finalization never accepts caller-supplied claim/path/job fields', async () => {
  const client = { rpc() { throw new Error('RPC must not run'); } } as unknown as SupabaseClient;
  const authorized = { ...deps, async createSupabaseServerClient() { return client; } };
  for (const extra of [{ claimToken: 'x' }, { storagePath: 'x' }, { jobs: [] }]) {
    assert.equal((await handleUploadFinalize(request({ intentId: '00000000-0000-4000-8000-000000000001', ...extra }), authorized)).status, 400);
  }
});
