import { assertReleaseApi } from '../support/local-target.mjs';
// Opt-in real PostgREST/Storage regression for path takeover and concurrent replacements.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { createClient } from '@supabase/supabase-js';
import { requireAdmin } from '../../src/lib/admin/auth.ts';
import { handleAssetUpload, handleAssetReplace } from '../../src/lib/admin/legacy-asset-upload.ts';
import { handleAssetDelete } from '../../src/lib/admin/asset-upload.ts';

assert.ok(process.env.LOCAL_SUPABASE_FIXTURE, 'LOCAL_SUPABASE_FIXTURE is required');
const config = JSON.parse(readFileSync(process.env.LOCAL_SUPABASE_FIXTURE, 'utf8'));
assertReleaseApi(config.apiUrl);
const admin = createClient(config.apiUrl, config.publishableKey, { auth: { persistSession: false, autoRefreshToken: false } });
const user = config.users.find((value) => value.kind === 'admin');
assert.equal((await admin.auth.signInWithPassword({ email: user.email, password: user.password })).error, null);
const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/lWQAAAAASUVORK5CYII=', 'base64');
const form = (replace) => {
  const value = new FormData();
  value.set('file', new File([png], 'test.png', { type: 'image/png' }));
  value.set('alt', 'Contoh test');
  if (!replace) value.set('kind', 'image');
  return value;
};
const request = (method, body) => new Request('http://127.0.0.1/api/admin/assets', { method, body });
const deps = (client) => ({ requireAdmin, async createSupabaseServerClient() { return client; }, revalidatePath() {} });
const uploaded = await handleAssetUpload(request('POST', form(false)), deps(admin));
assert.equal(uploaded.status, 201);
const { id } = await uploaded.json();
const original = (await admin.from('assets').select('*').eq('id', id).single()).data;
const aliasId = randomUUID();
let aliasError;
let aliasAttempted = false;
const racing = new Proxy(admin, {
  get(target, property) {
    if (property !== 'storage') return Reflect.get(target, property);
    return {
      from(bucket) {
        const real = target.storage.from(bucket);
        return new Proxy(real, {
          get(storage, method) {
            if (method === 'remove') return async (paths) => {
              if (paths.includes(original.storage_path)) {
                aliasAttempted = true;
                aliasError = (await admin.from('assets').insert({ ...original, id: aliasId })).error;
              }
              return storage.remove(paths);
            };
            const value = Reflect.get(storage, method);
            return typeof value === 'function' ? value.bind(storage) : value;
          },
        });
      },
    };
  },
});
try {
  await admin.storage.from('admin-assets').remove([original.storage_path]);
  assert.equal((await admin.storage.from('admin-assets').exists(original.storage_path)).data, true, 'active path deletion must be blocked by Storage RLS');
  const response = await handleAssetReplace(request('PUT', form(true)), id, deps(racing));
  assert.equal(response.status, 200, JSON.stringify(await response.json()));
  assert.equal(aliasAttempted, true);
  assert.ok(aliasError, 'concurrent alias must not acquire the retired path before object removal');
  assert.equal((await admin.storage.from('admin-assets').exists(original.storage_path)).data, false);
  console.log('PASS: direct active deletion denied; path takeover at the deletion boundary denied.');
  const outcomes = await Promise.all([
    handleAssetReplace(request('PUT', form(true)), id, deps(admin)),
    handleAssetReplace(request('PUT', form(true)), id, deps(admin)),
  ]);
  assert.ok(outcomes.some((result) => result.status === 200));
  const final = await admin.from('assets').select('storage_path').eq('id', id).single();
  assert.equal(final.error, null);
  assert.equal((await admin.storage.from('admin-assets').exists(final.data.storage_path)).data, true);
  console.log('PASS: actual concurrent replacements leave current metadata pointing to existing bytes.');
} finally {
  await admin.from('assets').delete().eq('id', aliasId);
  assert.equal((await handleAssetDelete(request('DELETE'), id, deps(admin))).status, 200);
  await admin.auth.signOut({ scope: 'local' });
}
