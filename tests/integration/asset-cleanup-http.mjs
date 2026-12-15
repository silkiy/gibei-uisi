// Opt-in real Next.js HTTP/SSR-cookie test, using only disposable local fixtures.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createServerClient } from '@supabase/ssr';

assert.ok(process.env.LOCAL_SUPABASE_FIXTURE, 'LOCAL_SUPABASE_FIXTURE is required');
const fixture = JSON.parse(readFileSync(process.env.LOCAL_SUPABASE_FIXTURE, 'utf8'));
assert.equal(fixture.apiUrl, 'http://127.0.0.1:55421', 'local Supabase only');
const base = process.env.LOCAL_APP_URL ?? 'http://127.0.0.1:3101';
const parsed = new URL(base);
assert.equal(parsed.hostname, '127.0.0.1', 'local Next.js only');
assert.equal(parsed.protocol, 'http:');
const endpoint = `${base}/api/admin/assets/cleanup`;
const sessions = [];
async function signIn(kind) {
  const jar = new Map();
  const client = createServerClient(fixture.apiUrl, fixture.publishableKey, {
    cookies: {
      getAll() { return [...jar].map(([name, value]) => ({ name, value })); },
      setAll(cookies) { for (const { name, value } of cookies) jar.set(name, value); },
    },
  });
  const user = fixture.users.find((entry) => entry.kind === kind);
  assert.equal((await client.auth.signInWithPassword({ email: user.email, password: user.password })).error, null);
  sessions.push(client);
  return [...jar].map(([name, value]) => `${name}=${value}`).join('; ');
}
try {
  assert.equal((await fetch(endpoint, { method: 'POST' })).status, 403);
  const nonadminCookie = await signIn('nonadmin');
  assert.equal((await fetch(endpoint, { method: 'POST', headers: { cookie: nonadminCookie } })).status, 403);
  const cookie = await signIn('admin');
  const headers = { cookie, origin: base };
  const response = await fetch(endpoint, { method: 'POST', headers });
  const responseBody = await response.json();
  assert.equal(response.status, 200, JSON.stringify(responseBody));
  assert.equal(response.headers.get('cache-control'), 'no-store');
  assert.deepEqual(Object.keys(responseBody).sort(), ['completed', 'failed', 'hasMore', 'processed']);
  assert.equal((await fetch(endpoint, { method: 'POST', headers: { ...headers, origin: 'https://evil.example' } })).status, 403);
  assert.equal((await fetch(endpoint, { method: 'POST', headers, body: JSON.stringify({ storage_path: 'unrelated' }) })).status, 400);
  console.log('PASS: actual Next HTTP cleanup endpoint verifies admin SSR cookies, denies non-admin/anonymous/CSRF, and rejects caller-controlled jobs.');

  // Exercise the approved upper bound through Next proxy + real Storage, not just the pure handler.
  const bytes = new Uint8Array(20 * 1024 * 1024);
  bytes.set(new TextEncoder().encode('%PDF-1.4\n%%EOF\n'));
  const form = new FormData();
  form.set('file', new File([bytes], 'local-limit-test.pdf', { type: 'application/pdf' }));
  form.set('kind', 'pdf');
  form.set('alt', 'Contoh signature fixture lokal');
  const upload = await fetch(`${base}/api/admin/assets`, { method: 'POST', headers, body: form });
  const asset = await upload.json();
  assert.equal(upload.status, 201, JSON.stringify(asset));
  try {
    assert.equal(asset.sizeBytes, bytes.length);
    assert.equal('storagePath' in asset, false);
    assert.equal('bucket' in asset, false);
  } finally {
    const deleted = await fetch(`${base}/api/admin/assets/${asset.id}`, { method: 'DELETE', headers });
    assert.equal(deleted.status, 200, JSON.stringify(await deleted.json()));
  }
  console.log('PASS: 20 MiB PDF-signature fixture passes actual Next proxy/upload/Storage/delete; no private path returned.');
} finally {
  for (const client of sessions) await client.auth.signOut({ scope: 'local' });
}
