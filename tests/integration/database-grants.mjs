// Destructive only to a NEW generated local stack. Never loads .env files.
// CLI 3.6.0: db reset/test are local by default; --remote is never constructed.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

assert.equal(process.env.ALLOW_LOCAL_GRANTS_RESET, '1', 'opt in with ALLOW_LOCAL_GRANTS_RESET=1');
const mode = process.argv[2] ?? 'both';
assert.ok(['strict', 'legacy', 'both'].includes(mode), 'only strict, legacy or both accepted');
assert.equal(process.argv.length <= 3, true, 'no extra CLI arguments accepted');
for (const name of ['NEXT_PUBLIC_SUPABASE_URL', 'SUPABASE_URL']) {
  if (process.env[name]) {
    assert.equal(new URL(process.env[name]).hostname, '127.0.0.1', 'refuse inherited hosted target');
  }
}
const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const cli = process.env.LOCAL_SUPABASE_CLI || 'supabase';
const tools = join(root, '.tools');
mkdirSync(tools, { recursive: true });
const env = Object.fromEntries(Object.entries(process.env).filter(([name]) =>
  !/^(SUPABASE_|PG|DATABASE_URL$|NEXT_PUBLIC_SUPABASE_)/.test(name)));
env.SUPABASE_TELEMETRY_DISABLED = '1';

async function assertPortFree(port) {
  const server = createServer();
  await new Promise((accept, reject) => {
    server.once('error', reject);
    server.listen(port, '127.0.0.1', accept);
  });
  await new Promise((accept, reject) => server.close((error) => error ? reject(error) : accept()));
}

for (const current of mode === 'both' ? ['strict', 'legacy'] : [mode]) {
  for (const port of [55620, 55621, 55622, 55623, 55624, 55629]) await assertPortFree(port);
  const workdir = mkdtempSync(join(tools, 'database-grants-'));
  const projectId = `grants-${randomUUID().slice(0, 8)}`;
  const network = `gibei-${projectId}`;
  const supabase = join(workdir, 'supabase');
  mkdirSync(supabase);
  cpSync(join(root, 'supabase/migrations'), join(supabase, 'migrations'), { recursive: true });
  cpSync(join(root, 'supabase/tests'), join(supabase, 'tests'), { recursive: true });
  writeFileSync(join(supabase, 'config.jsonc'), JSON.stringify({
    project_id: projectId,
    api: { enabled: true, port: 55621, auto_expose_new_tables: current === 'legacy' },
    db: {
      port: 55622, shadow_port: 55620, major_version: 17,
      seed: { enabled: false }, pooler: { enabled: false, port: 55629 },
    },
    auth: { site_url: 'http://127.0.0.1:3103', enable_signup: false, enable_anonymous_sign_ins: false },
    studio: { enabled: false, port: 55623 },
    local_smtp: { enabled: true, port: 55624 },
    realtime: { enabled: false }, storage: { enabled: true },
    analytics: { enabled: false }, edge_runtime: { enabled: false },
  }, null, 2));

  function run(args, stage) {
    const result = spawnSync(cli, [...args, '--workdir', workdir, '--network-id', network], {
      cwd: workdir, env, encoding: 'utf8', timeout: 240000, maxBuffer: 16 * 1024 * 1024,
    });
    const log = join(workdir, `${stage}-private.log`);
    // start can print local keys. Retain ignored private logs; never echo them.
    writeFileSync(log, `${result.stdout ?? ''}\n${result.stderr ?? ''}`, { mode: 0o600 });
    if (stage === 'test') process.stdout.write(result.stdout ?? '');
    assert.equal(result.status, 0, `${current} ${stage} failed; inspect ${log}`);
  }

  console.log(`Target: NEW disposable ${current} stack at 127.0.0.1:55622`);
  try {
    run(['start'], 'start');
    // Verify the exact container's published port before any reset.
    const inspect = spawnSync('docker', ['inspect', '--format', '{{json .NetworkSettings.Ports}}',
      `supabase_db_${projectId}`], { encoding: 'utf8', env });
    assert.equal(inspect.status, 0, 'cannot verify generated local DB container');
    const ports = JSON.parse(inspect.stdout);
    assert.ok(ports['5432/tcp']?.some((binding) => binding.HostPort === '55622'), 'wrong local DB port');
    run(['db', 'reset', '--no-seed', '--yes'], 'reset');
    run(['test', 'db', '--jobs', '1'], 'test');
    console.log(`PASS: ${current} fresh migrations and all SQL suites`);
  } finally {
    // --project-id scopes deletion to this invocation's generated stack only.
    // Never use --all or remove/reuse another stack's workdir.
    run(['stop', '--project-id', projectId, '--no-backup'], 'stop');
    console.log(`Stopped generated ${current} stack; its disposable volumes removed.`);
  }
}
