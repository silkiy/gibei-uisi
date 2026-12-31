import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const runner = fileURLToPath(new URL('../integration/database-grants.mjs', import.meta.url));

function refused(args: string[], overrides: Record<string, string>, message: RegExp) {
  const env = { ...process.env, ALLOW_LOCAL_GRANTS_RESET: '', NEXT_PUBLIC_SUPABASE_URL: '',
    SUPABASE_URL: '', LOCAL_SUPABASE_CLI: 'must-never-execute', ...overrides };
  const result = spawnSync(process.execPath, [runner, ...args], {
    env, encoding: 'utf8', timeout: 10000,
  });
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, message);
  assert.doesNotMatch(result.stdout, /Target: NEW disposable/);
}

test('grants runner refuses mutation without an explicit disposable reset opt-in', () => {
  refused(['strict'], {}, /opt in with ALLOW_LOCAL_GRANTS_RESET=1/);
});

test('grants runner never accepts a remote mode or forwarded CLI arguments', () => {
  refused(['remote'], { ALLOW_LOCAL_GRANTS_RESET: '1' }, /only strict, legacy or both/);
  refused(['strict', '--remote'], { ALLOW_LOCAL_GRANTS_RESET: '1' }, /no extra CLI arguments/);
});

test('grants runner refuses inherited hosted targets before running the CLI', () => {
  for (const name of ['NEXT_PUBLIC_SUPABASE_URL', 'SUPABASE_URL']) {
    refused(['strict'], { ALLOW_LOCAL_GRANTS_RESET: '1', [name]: 'https://example.supabase.co' },
      /refuse inherited hosted target/);
  }
});
