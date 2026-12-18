// Bounded provider recovery/throttling rehearsal on a DIFFERENT disposable stack.
// Never run on a hosted project, the review stack, or a real operator account.
import assert from 'node:assert/strict';
import { randomBytes, randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { createClient } from '@supabase/supabase-js';

assert.equal(process.env.ALLOW_LOCAL_AUTH_RATE_TEST, '1');
const api = 'http://127.0.0.1:55521', mail = 'http://127.0.0.1:55524';
const container = 'supabase_db_supabase-phase4-clean';
const bytes = readFileSync(process.env.LOCAL_AUTH_STATUS);
const status = JSON.parse(bytes.toString(bytes[0] === 0xff ? 'utf16le' : 'utf8').replace(/^\uFEFF/, ''));
function find(value, name) {
  if (!value || typeof value !== 'object') return undefined;
  for (const [key, entry] of Object.entries(value)) {
    if (key.toUpperCase() === name && typeof entry === 'string') return entry;
    const nested = find(entry, name); if (nested) return nested;
  }
}
const key = find(status, 'PUBLISHABLE_KEY');
assert.ok(key, 'Use only the local publishable key');
assert.equal(find(status, 'API_URL'), api);
const headers = { apikey: key, 'Content-Type': 'application/json' };
const users = [0, 1].map(() => ({ id: randomUUID(), email: `recovery-${randomUUID()}@example.test`,
  password: `Local!${randomBytes(24).toString('hex')}` }));
const literal = (text) => `'${text.replaceAll("'", "''")}'`;
function sql(text) {
  const result = spawnSync('docker', ['exec', '-i', container, 'psql', '-U', 'postgres', '-d', 'postgres', '-v', 'ON_ERROR_STOP=1', '-At'],
    { input: text, encoding: 'utf8' });
  assert.equal(result.status, 0, 'Disposable fixture SQL must succeed (no private SQL/error printed)');
  return result.stdout.trim();
}
const client = () => createClient(api, key, { auth: { persistSession: false, autoRefreshToken: false } });
async function recoveryToken(email) {
  const response = await client().auth.resetPasswordForEmail(email, { redirectTo: 'http://127.0.0.1:3103/admin/login' });
  assert.equal(response.error, null, 'Local recovery request must succeed');
  const search = await (await fetch(`${mail}/api/v1/search?query=${encodeURIComponent(`to:${email}`)}`)).json();
  assert.equal(search.messages.length, 1, 'Exactly one email delivered to local capture');
  const message = await (await fetch(`${mail}/api/v1/message/${search.messages[0].ID}`)).json();
  const links = (message.HTML ?? message.Text).replaceAll('&amp;', '&').match(/https?:\/\/[^"'<>\s]+/g) ?? [];
  const link = links.map((value) => new URL(value)).find((url) => url.pathname.endsWith('/verify'));
  assert.ok(link);
  assert.equal(link.origin, api);
  assert.equal(link.searchParams.get('redirect_to'), 'http://127.0.0.1:3103/admin/login');
  const token = link.searchParams.get('token'); assert.ok(token);
  return token; // Never print token, message bodies, sessions, or passwords.
}
try {
  sql(`begin; ${users.map((user) => `
    insert into auth.users(id,instance_id,aud,role,email,encrypted_password,email_confirmed_at,
      raw_app_meta_data,raw_user_meta_data,created_at,updated_at,confirmation_token,recovery_token,email_change_token_new,email_change)
    values (${literal(user.id)},'00000000-0000-0000-0000-000000000000','authenticated','authenticated',
      ${literal(user.email)},extensions.crypt(${literal(user.password)},extensions.gen_salt('bf')),now(),
      '{"provider":"email","providers":["email"]}','{}',now(),now(),'','','','');
    insert into auth.identities(id,user_id,provider_id,identity_data,provider,created_at,updated_at)
    values (gen_random_uuid(),${literal(user.id)},${literal(user.id)},
      jsonb_build_object('sub',${literal(user.id)},'email',${literal(user.email)},'email_verified',true),'email',now(),now());
  `).join('\n')} commit;`);
  const token = await recoveryToken(users[0].email), recovering = client();
  assert.equal((await recovering.auth.verifyOtp({ token_hash: token, type: 'recovery' })).error, null);
  const nextPassword = `Changed!${randomBytes(24).toString('hex')}`;
  assert.equal((await recovering.auth.updateUser({ password: nextPassword })).error, null);
  assert.ok((await client().auth.verifyOtp({ token_hash: token, type: 'recovery' })).error, 'Consumed token must not replay');
  assert.ok((await client().auth.signInWithPassword({ email: users[0].email, password: users[0].password })).error);
  assert.equal((await client().auth.signInWithPassword({ email: users[0].email, password: nextPassword })).error, null);
  const deniedRpc = await recovering.rpc('hook_password_verification_attempt', {
    event: { user_id: users[0].id, valid: true },
  });
  assert.ok(deniedRpc.error, 'An authenticated public-key user cannot invoke/reset the Auth hook');
  const expired = await recoveryToken(users[1].email);
  sql(`update auth.users set recovery_sent_at=now()-interval '1 hour' where id=${literal(users[1].id)};`);
  assert.ok((await client().auth.verifyOtp({ token_hash: expired, type: 'recovery' })).error, 'Expired recovery must fail');
  const signup = await fetch(`${api}/auth/v1/signup`, { method: 'POST', headers,
    body: JSON.stringify({ email: `disabled-${randomUUID()}@example.test`, password: nextPassword }) });
  const signupError = await signup.json();
  assert.equal(signupError.error_code, 'signup_disabled');
  assert.ok(signup.status >= 400 && signup.status < 500);
  // The local provider omits RATE_LIMIT_HEADER, so IP limits alone are not a
  // guarantee. Exercise the durable password hook against an owned account.
  const failures = await Promise.all(Array.from({ length: 10 }, async () => {
    const response = await fetch(`${api}/auth/v1/token?grant_type=password`, { method: 'POST', headers,
      body: JSON.stringify({ email: users[1].email, password: 'Wrong!LocalOnly123' }) });
    return response.status;
  }));
  assert.ok(failures.every((status) => status === 400));
  assert.equal(sql(`select attempts from public.password_attempt_windows where user_id=${literal(users[1].id)};`), '10');
  const spoof = await fetch(`${api}/auth/v1/token?grant_type=password`, { method: 'POST',
    headers: { ...headers, 'Sb-Forwarded-For': '198.51.100.77', 'X-Forwarded-For': '198.51.100.88' },
    body: JSON.stringify({ email: users[1].email, password: users[1].password }) });
  assert.equal(spoof.status, 400, 'A correct guess cannot bypass the account cooldown using forwarded IP');
  const restarted = spawnSync(process.execPath, ['--input-type=module', '-e', `
    const r = await fetch('${api}/auth/v1/token?grant_type=password', {
      method:'POST', headers:JSON.parse(process.env.GUARD_HEADERS), body:process.env.GUARD_PAYLOAD
    }); console.log(r.status);`], { env: { ...process.env, GUARD_HEADERS: JSON.stringify(headers),
      GUARD_PAYLOAD: JSON.stringify({ email: users[1].email, password: users[1].password }) }, encoding: 'utf8' });
  assert.equal(restarted.status, 0);
  assert.equal(restarted.stdout.trim(), '400', 'A fresh Node process still observes the database cooldown');
  sql(`update public.password_attempt_windows set window_started_at=now()-interval '6 minutes' where user_id=${literal(users[1].id)};`);
  assert.equal((await client().auth.signInWithPassword({ email: users[1].email, password: users[1].password })).error, null);
  console.log('PASS: local recovery email/allowlisted redirect, password reset/new login/old-password denial, consumed and expired token denial, signup disabled; actual Auth hook enforces 10-failure cooldown across forwarded-IP spoofing and a fresh process, then permits login after cooldown.');
} finally {
  sql(`delete from auth.users where id in (${users.map((user) => literal(user.id)).join(',')});`);
}
