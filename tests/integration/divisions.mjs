import { assertReleaseApi } from '../support/local-target.mjs';
// Opt-in, disposable local Auth/PostgREST test. No hosted project or service-role client.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createClient } from '@supabase/supabase-js';
import { requireAdmin } from '../../src/lib/admin/auth.ts';
import { mutateDivision } from '../../src/lib/admin/divisions.ts';
import { readPublishedDivisions } from '../../src/lib/admin/public-divisions.ts';

assert.ok(process.env.LOCAL_SUPABASE_FIXTURE);
const fixture = JSON.parse(readFileSync(process.env.LOCAL_SUPABASE_FIXTURE, 'utf8'));
assertReleaseApi(fixture.apiUrl);
const client = () => createClient(fixture.apiUrl, fixture.publishableKey, { auth: { persistSession: false, autoRefreshToken: false } });
const admin = client(), nonadmin = client(), anon = client();
async function login(target, kind) {
  const user = fixture.users.find((entry) => entry.kind === kind);
  assert.equal((await target.auth.signInWithPassword({ email: user.email, password: user.password })).error, null);
}
await login(admin, 'admin');
await login(nonadmin, 'nonadmin');
const paths = [];
const deps = (target) => ({ client: target, authorize: () => requireAdmin(target), revalidate: (path) => paths.push(path) });
const title = `Local integration ${crypto.randomUUID()}`;
const input = { title, description: 'Contoh pengujian lokal.', icon: 'users', highlight: true, status: 'draft', sort_order: 0 };
let id;
try {
  for (const target of [anon, nonadmin]) {
    assert.equal((await mutateDivision({ operation: 'create', input }, deps(target))).ok, false);
    const blocked = await target.from('divisions').insert({ ...input, id: `div-${crypto.randomUUID()}` });
    assert.ok(blocked.error, 'RLS independently denies direct insertion');
  }
  assert.equal((await mutateDivision({ operation: 'create', input }, deps(admin))).ok, true);
  const current = await admin.from('divisions').select('*').eq('title', title).single();
  assert.equal(current.error, null);
  id = current.data.id;
  assert.match(id, /^div-/);
  assert.equal((await anon.from('divisions').select('id').eq('id', id)).data.length, 0);
  assert.equal((await nonadmin.from('divisions').select('id').eq('id', id)).data.length, 0);
  assert.equal((await readPublishedDivisions(admin)).some((row) => row.id === id), false, 'explicit filter also protects admin-cookie visits');
  const publish = { ...input, status: 'published' };
  const edit = { operation: 'update', id, version: current.data.updated_at, input: publish };
  assert.equal((await mutateDivision(edit, deps(admin))).ok, true);
  const published = await readPublishedDivisions(anon);
  assert.equal(published[0].id, id);
  assert.equal(published[0].highlight, true);
  assert.equal('owner_admin_id' in published[0], false);
  assert.equal((await mutateDivision(edit, deps(admin))).ok, false, 'stale update rejected');
  assert.equal((await mutateDivision({ operation: 'delete', id, version: current.data.updated_at }, deps(admin))).ok, false, 'stale deletion rejected');
  for (const target of [anon, nonadmin]) {
    await target.from('divisions').update({ title: 'unauthorized' }).eq('id', id);
    await target.from('divisions').delete().eq('id', id);
    assert.equal((await admin.from('divisions').select('title').eq('id', id).single()).data.title, title);
  }
  const latest = (await admin.from('divisions').select('updated_at').eq('id', id).single()).data;
  assert.equal((await mutateDivision({ operation: 'update', id, version: latest.updated_at, input: { ...input, sort_order: 2147483647 } }, deps(admin))).ok, true);
  assert.equal((await readPublishedDivisions(anon)).some((row) => row.id === id), false);
  const version = (await admin.from('divisions').select('updated_at').eq('id', id).single()).data.updated_at;
  assert.equal((await mutateDivision({ operation: 'delete', id, version }, deps(admin))).ok, true);
  assert.equal((await admin.from('divisions').select('id').eq('id', id)).data.length, 0);
  assert.deepEqual(paths, ['/', '/admin/divisi', '/', '/admin/divisi', '/', '/admin/divisi', '/', '/admin/divisi']);
  console.log('PASS: real admin CRUD, stale edit/delete guards, published order/projection, unpublish, anonymous/non-admin RLS, and revalidation.');
} finally {
  if (id) await admin.from('divisions').delete().eq('id', id);
  await admin.auth.signOut({ scope: 'local' });
  await nonadmin.auth.signOut({ scope: 'local' });
}
