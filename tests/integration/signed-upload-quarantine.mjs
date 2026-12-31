// P2 experiment, not application upload code. Owns a NEW local stack only.
import assert from 'node:assert/strict';
import { randomBytes, randomUUID, createHash } from 'node:crypto';
import { spawn, spawnSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createClient } from '@supabase/supabase-js';
import { verifyUploadIntentFlow } from './upload-intent-flow.mjs';

assert.equal(process.env.ALLOW_LOCAL_QUARANTINE_PROOF, '1', 'opt in with ALLOW_LOCAL_QUARANTINE_PROOF=1');
assert.equal(process.argv.length, 2, 'no forwarded CLI arguments accepted');
for (const name of ['NEXT_PUBLIC_SUPABASE_URL', 'SUPABASE_URL']) {
  if (process.env[name]) assert.equal(new URL(process.env[name]).hostname, '127.0.0.1', 'refuse inherited hosted target');
}
const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const cli = process.env.LOCAL_SUPABASE_CLI || 'supabase';
const env = Object.fromEntries(Object.entries(process.env).filter(([name]) =>
  !/^(SUPABASE_|PG|DATABASE_URL$|NEXT_PUBLIC_SUPABASE_)/i.test(name)));
env.SUPABASE_TELEMETRY_DISABLED = '1';
for (const port of [55720, 55721, 55722, 55723, 55724, 55729]) {
  const server = createServer();
  await new Promise((accept, reject) => {
    server.once('error', reject);
    server.listen(port, '127.0.0.1', accept);
  });
  await new Promise((accept, reject) => server.close((error) => error ? reject(error) : accept()));
}
mkdirSync(join(root, '.tools'), { recursive: true });
const workdir = mkdtempSync(join(root, '.tools/quarantine-proof-'));
const projectId = `quarantine-${randomUUID().slice(0, 8)}`;
const container = `supabase_db_${projectId}`, network = `gibei-${projectId}`;
const supabase = join(workdir, 'supabase'), api = 'http://127.0.0.1:55721';
mkdirSync(supabase);
cpSync(join(root, 'supabase/migrations'), join(supabase, 'migrations'), { recursive: true });
writeFileSync(join(supabase, 'config.jsonc'), JSON.stringify({
  project_id: projectId,
  api: { enabled: true, port: 55721, auto_expose_new_tables: false },
  db: { port: 55722, shadow_port: 55720, major_version: 17, seed: { enabled: false },
    pooler: { enabled: false, port: 55729 } },
  auth: { site_url: 'http://127.0.0.1:3103', enable_signup: false, enable_anonymous_sign_ins: false },
  studio: { enabled: false, port: 55723 }, local_smtp: { enabled: true, port: 55724 },
  realtime: { enabled: false }, storage: { enabled: true },
  analytics: { enabled: false }, edge_runtime: { enabled: false },
}, null, 2));

function run(args, stage) {
  const result = spawnSync(cli, [...args, '--workdir', workdir, '--network-id', network], {
    cwd: workdir, env, encoding: 'utf8', timeout: 240000, maxBuffer: 16 * 1024 * 1024,
  });
  const log = join(workdir, `${stage}-private.log`);
  writeFileSync(log, `${result.stdout ?? ''}\n${result.stderr ?? ''}`, { mode: 0o600 });
  assert.equal(result.status, 0, `${stage} failed; inspect ignored private log ${log}`);
  return result.stdout;
}
const psqlArgs = ['exec', '-i', container, 'psql', '-U', 'postgres', '-d', 'postgres',
  '-v', 'ON_ERROR_STOP=1', '-At'];
function sql(text) {
  const result = spawnSync('docker', psqlArgs, { env, input: text, encoding: 'utf8', timeout: 15000 });
  if (result.status !== 0) writeFileSync(join(workdir, 'sql-error-private.log'), result.stderr ?? '', { mode: 0o600 });
  assert.equal(result.status, 0, 'Disposable SQL failed; no SQL/credential values printed');
  return result.stdout.trim();
}
function session(text) {
  const child = spawn('docker', psqlArgs, { env, stdio: ['pipe', 'pipe', 'pipe'] });
  let output = '';
  child.stdout.on('data', (chunk) => { output += chunk; });
  child.stderr.resume(); // SQL values never echoed to the console.
  const done = new Promise((accept, reject) => {
    child.on('error', reject);
    child.on('close', (code) => code === 0 ? accept(output) : reject(new Error('Proof SQL session failed')));
  });
  // Attach a handler immediately; the awaited promise still rejects normally.
  done.catch(() => {});
  child.stdin.write(text);
  return { child, done, output: () => output };
}
async function until(predicate, label) {
  const deadline = Date.now() + 10000;
  while (Date.now() < deadline) {
    if (predicate()) return;
    await new Promise((accept) => setTimeout(accept, 50));
  }
  throw new Error(`Proof barrier timed out: ${label}`);
}
function find(value, name) {
  if (!value || typeof value !== 'object') return undefined;
  for (const [key, entry] of Object.entries(value)) {
    if (key.toUpperCase() === name && typeof entry === 'string') return entry;
    const nested = find(entry, name); if (nested) return nested;
  }
}
const literal = (text) => `'${text.replaceAll("'", "''")}'`;
const digest = (bytes) => createHash('sha256').update(bytes).digest('hex');
console.log('Target: NEW disposable signed-upload proof at 127.0.0.1:55721/55722');
let proofFailure;
try {
  run(['start'], 'start');
  const inspect = spawnSync('docker', ['inspect', '--format', '{{json .NetworkSettings.Ports}}', container], { env, encoding: 'utf8' });
  assert.equal(inspect.status, 0, 'cannot verify generated DB container');
  assert.ok(JSON.parse(inspect.stdout)['5432/tcp']?.some((binding) => binding.HostPort === '55722'), 'wrong DB port');
  const status = JSON.parse(run(['status', '-o', 'json'], 'status'));
  assert.equal(find(status, 'API_URL'), api, 'wrong generated API URL');
  const key = find(status, 'PUBLISHABLE_KEY');
  assert.ok(key, 'local publishable key missing');
  const client = () => createClient(api, key, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } });
  const admin = client(), anonymous = client(), outsider = client();
  const users = [true, false].map((isAdmin) => ({ id: randomUUID(), isAdmin,
    email: `quarantine-${randomUUID()}@example.test`, password: `Local!${randomBytes(24).toString('hex')}` }));
  assert.equal(sql('select count(*) from auth.users;'), '0', 'proof stack must start empty');
  sql(`begin; ${users.map((user) => `
    insert into auth.users(id,instance_id,aud,role,email,encrypted_password,email_confirmed_at,
      raw_app_meta_data,raw_user_meta_data,created_at,updated_at,confirmation_token,recovery_token,email_change_token_new,email_change)
    values (${literal(user.id)},'00000000-0000-0000-0000-000000000000','authenticated','authenticated',
      ${literal(user.email)},extensions.crypt(${literal(user.password)},extensions.gen_salt('bf')),now(),
      '{"provider":"email","providers":["email"]}','{}',now(),now(),'','','','');
    insert into auth.identities(id,user_id,provider_id,identity_data,provider,created_at,updated_at)
    values (gen_random_uuid(),${literal(user.id)},${literal(user.id)},
      jsonb_build_object('sub',${literal(user.id)},'email',${literal(user.email)},'email_verified',true),'email',now(),now());
    ${user.isAdmin ? `insert into public.admins(user_id) values (${literal(user.id)});` : ''}
  `).join('\n')} commit;`);
  sql(readFileSync(join(root, 'tests/fixtures/quarantine-proof.sql'), 'utf8'));
  assert.ok(!(await admin.auth.signInWithPassword(users[0])).error, 'local admin sign-in failed');
  assert.ok(!(await outsider.auth.signInWithPassword(users[1])).error, 'local non-admin sign-in failed');
  const bucket = admin.storage.from('quarantine-proof');
  const bytes = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/lWQAAAAASUVORK5CYII=', 'base64');
  let lastPutError;
  function backendFileCount() {
    // Read-only inspection of this NEW local file backend, not managed hosted
    // files or SQL-driven OS access. Print counts only, never paths/content.
    const script = `
      const fs=require('node:fs'), path=require('node:path');
      const root=process.env.STORAGE_FILE_BACKEND_PATH||process.env.FILE_STORAGE_BACKEND_PATH;
      if(process.env.STORAGE_BACKEND!=='file'||!root) process.exit(2);
      function count(dir,inBucket=false) {
        let total=0;
        for(const e of fs.readdirSync(dir,{withFileTypes:true})) {
          const mine=inBucket||e.name==='quarantine-proof', full=path.join(dir,e.name);
          if(e.isDirectory()) total+=count(full,mine);
          else if(e.isFile()&&mine) total++;
        }
        return total;
      }
      console.log(count(root));
    `;
    const result = spawnSync('docker', ['exec', `supabase_storage_${projectId}`, 'node', '-e', script],
      { env, encoding: 'utf8', timeout: 10000 });
    assert.equal(result.status, 0, 'cannot inspect disposable file-backend count');
    const count = Number(result.stdout.trim());
    assert.ok(Number.isInteger(count) && count >= 0, 'invalid backend file count');
    return count;
  }
  function reserve(path) { sql(`insert into quarantine_proof.reservations(path) values (${literal(path)});`); }
  async function mint(path) {
    const result = await bucket.createSignedUploadUrl(path, { upsert: false });
    assert.ok(!result.error && result.data, 'admin signed capability mint failed');
    const url = new URL(result.data.signedUrl);
    assert.equal(url.origin, api, 'signed target must be local');
    assert.ok(url.pathname.startsWith('/storage/v1/object/upload/sign/quarantine-proof/'));
    return url;
  }
  async function put(url, content = bytes, extra = {}) {
    // Deliberately NO Authorization/session JWT, only a public key and capability.
    const response = await fetch(url, { method: 'PUT', body: content,
      headers: { apikey: key, 'Content-Type': 'image/png', ...extra }, signal: AbortSignal.timeout(30000) });
    const responseBytes = Buffer.from(await response.arrayBuffer());
    lastPutError = undefined;
    if (!response.ok) {
      writeFileSync(join(workdir, 'last-upload-error-private.json'),
        JSON.stringify({ status: response.status, body: responseBytes.toString('utf8') }), { mode: 0o600 });
      try { lastPutError = JSON.parse(responseBytes.toString('utf8')); } catch { /* Assertion below rejects an unknown provider result. */ }
    }
    return response.ok;
  }
  async function exists(path) {
    // storage-js 2.119.2 returns { data:false, error:NoSuchKey } for absence;
    // other provider/auth failures throw. Do not mistake an arbitrary error
    // for absence, or require null error on the documented missing-key result.
    const result = await bucket.exists(path);
    assert.equal(typeof result.data, 'boolean', 'invalid object existence result');
    return result.data;
  }
  async function remove(path) {
    assert.ok(!(await bucket.remove([path])).error, 'private object cleanup failed');
    assert.equal(await exists(path), false, 'cleanup must prove actual absence');
  }
  async function sameBytes(path) {
    const result = await bucket.download(path);
    assert.ok(!result.error && result.data, 'private byte readback failed');
    assert.equal(digest(Buffer.from(await result.data.arrayBuffer())), digest(bytes), 'stored bytes changed');
  }

  // Control: a live-policy snapshot at mint time is NOT capability revocation.
  reserve('control.png');
  const control = await mint('control.png');
  sql("update quarantine_proof.reservations set state='retired' where path='control.png';");
  assert.equal(await put(control), true, 'control must reproduce late upload without the DB lock/state guard');
  assert.equal(await exists('control.png'), true);
  await remove('control.png');
  console.log('CONTROL: signed capability creates late bytes after reservation retirement when only RLS is used.');
  sql('update quarantine_proof.controls set guarded=true;');

  reserve('immutable.png');
  assert.ok((await anonymous.storage.from('quarantine-proof').createSignedUploadUrl('immutable.png')).error, 'anonymous mint must fail');
  assert.ok((await outsider.storage.from('quarantine-proof').createSignedUploadUrl('immutable.png')).error, 'non-admin mint must fail');
  const signed = await mint('immutable.png');
  assert.equal(await put(signed), true, 'direct capability upload should work without a session JWT');
  await sameBytes('immutable.png');
  assert.ok(backendFileCount() > 0, 'physical-backend probe must see committed proof bytes');
  assert.equal(await put(signed, Buffer.from('changed'), { 'x-upsert': 'true' }), false, 'caller cannot enable overwrite');
  await sameBytes('immutable.png');
  assert.ok((await anonymous.storage.from('quarantine-proof').download('immutable.png')).error, 'anonymous byte read must fail');
  assert.ok((await outsider.storage.from('quarantine-proof').download('immutable.png')).error, 'non-admin byte read must fail');
  assert.equal((await fetch(`${api}/storage/v1/object/public/quarantine-proof/immutable.png`)).ok, false, 'public raw URL must fail');
  sql("update quarantine_proof.reservations set state='retired' where path='immutable.png';");
  await remove('immutable.png');
  assert.equal(await put(signed), false, 'retired capability cannot resurrect deleted bytes');
  assert.equal(await exists('immutable.png'), false);
  console.log('PASS: admin-only mint, no session JWT on PUT, immutable bytes, private read and retired-token replay denial.');

  for (const state of ['claimed', 'retired', 'expired']) {
    const path = `${state}.png`; reserve(path);
    const capability = await mint(path);
    sql(state === 'expired'
      ? `update quarantine_proof.reservations set expires_at=now()-interval '1 second' where path=${literal(path)};`
      : `update quarantine_proof.reservations set state=${literal(state)} where path=${literal(path)};`);
    assert.equal(await put(capability), false, `${state} reservation must reject an otherwise valid signed token`);
    assert.equal(await exists(path), false);
  }
  console.log('PASS: claim/retirement/reservation expiry deny still-valid signed capabilities before object arrival.');

  // Pause a REAL Storage permission-probe INSERT after its reservation lock.
  // Storage v1.106.5 rolls that probe back before writing/finally authorizing
  // bytes. Retirement must wait, then the subsequent write must be denied.
  // A permission-probe lock does NOT span the entire HTTP upload request.
  reserve('race.png');
  const race = await mint('race.png');
  const barrier = session("begin; select pg_advisory_lock(7242011); select 'BARRIER_READY';\n");
  let retirement;
  let upload;
  try {
    await until(() => barrier.output().includes('BARRIER_READY'), 'advisory lock held');
    upload = put(race);
    await until(() => sql("select count(*) from pg_locks where locktype='advisory' and objid=7242011 and not granted;") === '1', 'Storage INSERT has reservation lock');
    retirement = session("set application_name='quarantine-proof-retire'; update quarantine_proof.reservations set state='retired' where path='race.png' returning state;\n");
    retirement.child.stdin.end();
    await until(() => sql("select count(*) from pg_stat_activity where application_name='quarantine-proof-retire' and wait_event_type='Lock';") === '1', 'retirement waits for in-flight INSERT');
    assert.equal(sql("select state from quarantine_proof.reservations where path='race.png';"), 'receiving');
  } finally {
    barrier.child.stdin.end('commit;\n');
    await barrier.done;
    if (upload) {
      assert.equal(await upload, false, 'retired reservation must deny post-probe persistence');
      assert.equal(lastPutError?.code, 'AccessDenied', 'must be guard denial, not a timeout/network failure');
      assert.equal(lastPutError?.statusCode, '403');
    }
    if (retirement) assert.match(await retirement.done, /retired/);
  }
  assert.equal(sql("select state from quarantine_proof.reservations where path='race.png';"), 'retired');
  assert.equal(await exists('race.png'), false, 'rejected upload cannot publish metadata');
  await remove('race.png');
  assert.equal(await put(race), false, 'late replay cannot arrive after cleanup acknowledgement');
  assert.equal(await exists('race.png'), false);
  await until(() => backendFileCount() === 0, 'provider removes uncommitted bytes as well as metadata');
  console.log('PASS: in-flight permission INSERT blocks retirement; post-probe persistence/replay denied; metadata and physical proof bytes absent.');

  assert.equal(sql("select count(*) from storage.objects where bucket_id='quarantine-proof';"), '0');
  assert.ok(!(await admin.storage.deleteBucket('quarantine-proof')).error, 'proof bucket removal failed');
  await verifyUploadIntentFlow({admin,anonymous,outsider,api,key,localSql:sql});
  for (const user of [admin, outsider]) await user.auth.signOut();
  sql(`delete from auth.users where id in (${users.map((user) => literal(user.id)).join(',')});`);
  assert.equal(sql('select count(*) from auth.users;'), '0');
  assert.equal(sql('select count(*) from public.admins;'), '0');
  console.log('PASS: all proof bytes/bucket and disposable identities removed before stack teardown.');
} catch (error) {
  proofFailure = error;
} finally {
  try {
    run(['stop', '--project-id', projectId, '--no-backup'], 'stop');
    console.log('Stopped generated quarantine proof stack; its disposable volumes removed.');
  } catch (cleanupFailure) {
    if (proofFailure) throw new AggregateError([proofFailure, cleanupFailure], 'Proof and teardown both failed; original error preserved');
    throw cleanupFailure;
  }
}
if (proofFailure) throw proofFailure;
