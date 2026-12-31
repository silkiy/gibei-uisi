import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const runner = fileURLToPath(new URL('../integration/signed-upload-quarantine.mjs', import.meta.url));

function refused(args: string[], overrides: Record<string, string>, message: RegExp) {
  const env = { ...process.env, ALLOW_LOCAL_QUARANTINE_PROOF: '', NEXT_PUBLIC_SUPABASE_URL: '',
    SUPABASE_URL: '', LOCAL_SUPABASE_CLI: 'must-never-execute', ...overrides };
  const result = spawnSync(process.execPath, [runner, ...args], { env, encoding: 'utf8', timeout: 10000 });
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, message);
  assert.doesNotMatch(result.stdout, /Target: NEW disposable/);
}

test('quarantine proof refuses to create a stack without explicit opt-in', () => {
  refused([], {}, /opt in with ALLOW_LOCAL_QUARANTINE_PROOF=1/);
});

test('quarantine proof refuses forwarded remote and arbitrary CLI arguments', () => {
  refused(['--remote'], { ALLOW_LOCAL_QUARANTINE_PROOF: '1' }, /no forwarded CLI arguments/);
});

test('quarantine proof refuses inherited hosted targets before any stack creation', () => {
  for (const name of ['NEXT_PUBLIC_SUPABASE_URL', 'SUPABASE_URL']) {
    refused([], { ALLOW_LOCAL_QUARANTINE_PROOF: '1', [name]: 'https://example.supabase.co' },
      /refuse inherited hosted target/);
  }
});
