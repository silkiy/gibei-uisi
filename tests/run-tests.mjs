import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { resolve } from 'node:path';

const mode = process.argv[2] ?? 'all';
assert.equal(process.argv.length, 3, 'Use one named local test mode; forwarded CLI arguments are not accepted');
const suites = {
  integration: [['release-local.mjs', 'ALLOW_LOCAL_RELEASE_TEST']],
  sql: [['database-grants.mjs', 'ALLOW_LOCAL_GRANTS_RESET', 'both']],
  quarantine: [['signed-upload-quarantine.mjs', 'ALLOW_LOCAL_QUARANTINE_PROOF']],
  captcha: [['captcha-local.mjs', 'ALLOW_LOCAL_CAPTCHA_TEST']],
  layout: [['admin-layout-local.mjs', 'ALLOW_LOCAL_ADMIN_LAYOUT_TEST']],
};
assert.ok(mode === 'all' || Object.hasOwn(suites, mode), 'Unknown local test mode');
assert.ok(!process.env.VERCEL, 'Disposable tests must not run on a deployment');
for (const name of ['SUPABASE_URL', 'NEXT_PUBLIC_SUPABASE_URL']) {
  if (process.env[name]) assert.equal(new URL(process.env[name]).hostname, '127.0.0.1', 'Refuse inherited hosted target');
}
function run(args, extra = {}) {
  return new Promise((accept, reject) => {
    const child = spawn(process.execPath, args, { cwd: resolve('.'), env: { ...process.env, NEXT_TELEMETRY_DISABLED: '1', ...extra }, stdio: 'inherit' });
    child.once('error', reject);
    child.once('exit', (code, signal) => code === 0 ? accept() : reject(new Error(`Local tests failed (${signal ?? code})`)));
  });
}
try {
  if (mode === 'all') await run(['--test', 'tests/unit/*.test.ts']);
  const selected = mode === 'all' ? [...suites.integration, ...suites.sql, ...suites.quarantine, ...suites.captcha] : suites[mode];
  for (const [file, optIn, ...args] of selected) {
    console.log(`Running local suite: ${file}`);
    await run([resolve('tests/integration', file), ...args], { [optIn]: '1' });
  }
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
