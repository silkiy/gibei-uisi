import { assertReleaseApi } from '../support/local-target.mjs';
// Opt-in, disposable local Supabase only. No service-role key or .env.local access.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFileSync, writeFileSync, mkdtempSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { createClient } from '@supabase/supabase-js';
import { requireAdmin } from '../../src/lib/admin/auth.ts';
import { removeStorageObject, reserveAssetUpload } from '../../src/lib/admin/asset-cleanup.ts';
import { handleAssetUpload, handleAssetReplace } from '../../src/lib/admin/legacy-asset-upload.ts';
import { handleAssetDelete, handleAssetCleanup } from '../../src/lib/admin/asset-upload.ts';

const fixturePath = process.env.LOCAL_SUPABASE_FIXTURE;
assert.ok(fixturePath, 'Set LOCAL_SUPABASE_FIXTURE to an ignored local account fixture file');
const config = JSON.parse(readFileSync(fixturePath, 'utf8'));
assertReleaseApi(config.apiUrl);
const admin = createClient(config.apiUrl, config.publishableKey, { auth: { persistSession: false, autoRefreshToken: false } });
const credentials = config.users.find((user) => user.kind === 'admin');
assert.equal((await admin.auth.signInWithPassword({ email: credentials.email, password: credentials.password })).error, null);
const deps = (client = admin) => ({ requireAdmin, async createSupabaseServerClient() { return client; }, revalidatePath() {} });
const request = (method, body) => new Request('http://127.0.0.1/api/admin/assets', { method, body });
const lookup = async (path) => {
  const result = await admin.from('asset_object_lifecycle').select('state,cleaned_at').eq('storage_path', path).single();
  assert.equal(result.error, null);
  return result.data;
};

if (process.argv[2] === '--replay') {
  const state = JSON.parse(readFileSync(process.argv[3], 'utf8'));
  const response = await handleAssetCleanup(request('POST'), deps());
  assert.equal(response.status, 200, 'fresh process must finish persistent jobs');
  const body = await response.json();
  assert.ok(body.completed >= state.retiredPaths.length);
  assert.equal(body.failed, 0);
  for (const path of state.retiredPaths) {
    assert.equal((await lookup(path)).state, 'retired');
    assert.ok((await lookup(path)).cleaned_at);
    assert.equal((await admin.storage.from('admin-assets').exists(path)).data, false);
    assert.ok(!JSON.stringify(body).includes(path));
  }
  assert.equal((await admin.storage.from('admin-assets').exists(state.activePath)).data, true);
  assert.equal((await lookup(state.pendingPath)).state, 'pending', 'unexpired in-flight upload must survive retry');
  assert.equal((await admin.storage.from('admin-assets').exists(state.pendingPath)).data, true);
  await admin.auth.signOut({ scope: 'local' });
  console.log('PASS: new Node process recovered persisted jobs without touching active or unexpired uploads.');
  process.exit(0);
}

const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/lWQAAAAASUVORK5CYII=', 'base64');
const form = (replace = false) => {
  const data = new FormData();
  data.set('file', new File([png], 'test.png', { type: 'image/png' }));
  data.set('alt', 'Contoh test lokal');
  if (!replace) data.set('kind', 'image');
  return data;
};
async function upload() {
  const response = await handleAssetUpload(request('POST', form()), deps());
  assert.equal(response.status, 201);
  const asset = await response.json();
  const row = await admin.from('assets').select('storage_path').eq('id', asset.id).single();
  assert.equal(row.error, null);
  return { id: asset.id, path: row.data.storage_path };
}
const failCleanup = new Proxy(admin, {
  get(target, property) {
    if (property !== 'storage') return Reflect.get(target, property);
    return {
      from(bucket) {
        const real = target.storage.from(bucket);
        return new Proxy(real, {
          get(storage, method) {
            if (method === 'remove') return async () => ({ data: null, error: { message: 'injected cleanup failure' } });
            const value = Reflect.get(storage, method);
            return typeof value === 'function' ? value.bind(storage) : value;
          },
        });
      },
    };
  },
});
let original;
let deleted;
let pendingPath;
try {
  original = await upload();
  deleted = await upload();
  const movedPath = original.path.replace(/[^/]+$/, `${randomUUID()}.png`);
  try {
    assert.ok((await admin.storage.from('admin-assets').move(original.path, movedPath)).error, 'direct Storage move must not bypass path ownership');
    assert.equal((await admin.storage.from('admin-assets').exists(original.path)).data, true);
  } finally {
    await removeStorageObject(admin, movedPath);
  }
  const replaced = await handleAssetReplace(request('PUT', form(true)), original.id, deps(failCleanup));
  assert.equal(replaced.status, 500);
  assert.equal((await replaced.json()).applied, true);
  assert.equal((await handleAssetDelete(request('DELETE'), deleted.id, deps(failCleanup))).status, 500);
  for (const path of [original.path, deleted.path]) {
    const job = await lookup(path);
    assert.equal(job.state, 'retired');
    assert.equal(job.cleaned_at, null);
    assert.equal((await admin.storage.from('admin-assets').exists(path)).data, true);
  }
  const activePath = (await admin.from('assets').select('storage_path').eq('id', original.id).single()).data.storage_path;
  const pendingId = randomUUID();
  pendingPath = `image/${pendingId}/${randomUUID()}.png`;
  assert.equal(await reserveAssetUpload(admin, pendingId, pendingPath), true);
  assert.equal((await admin.storage.from('admin-assets').upload(pendingPath, png, { contentType: 'image/png' })).error, null);
  const stateDirectory = mkdtempSync(join(dirname(resolve(fixturePath)), 'recovery-'));
  const statePath = join(stateDirectory, 'state.json');
  writeFileSync(statePath, JSON.stringify({ retiredPaths: [original.path, deleted.path], activePath, pendingPath }));
  // New process: no in-memory client, fault injection, or job list is shared.
  const child = spawnSync(process.execPath, [fileURLToPath(import.meta.url), '--replay', statePath], { encoding: 'utf8', timeout: 45000 });
  assert.equal(child.status, 0, child.stderr || child.stdout);
  console.log(child.stdout.trim());
  const replay = await handleAssetCleanup(request('POST'), deps());
  assert.equal(replay.status, 200);
  assert.equal((await replay.json()).failed, 0);
  console.log('PASS: failed replacement/deletion jobs persisted, recovered after process restart, and replayed idempotently.');
} finally {
  if (original) await handleAssetDelete(request('DELETE'), original.id, deps());
  if (deleted) await handleAssetDelete(request('DELETE'), deleted.id, deps());
  if (pendingPath) await removeStorageObject(admin, pendingPath);
  await admin.auth.signOut();
}
