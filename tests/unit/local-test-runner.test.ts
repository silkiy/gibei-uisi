import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const runner = fileURLToPath(new URL('../run-tests.mjs', import.meta.url));
test('test entrypoint refuses unknown modes, forwarded arguments and deployment environments', () => {
  for (const { args, overrides, expected } of [
    { args: ['remote'], overrides: {}, expected: /Unknown local test mode/ },
    { args: ['integration', '--remote'], overrides: {}, expected: /forwarded CLI arguments/ },
    { args: ['integration'], overrides: { VERCEL: '1' }, expected: /must not run on a deployment/ },
    { args: ['integration'], overrides: { SUPABASE_URL: 'https://example.supabase.co' }, expected: /Refuse inherited hosted/ },
    { args: ['integration'], overrides: { NEXT_PUBLIC_SUPABASE_URL: 'https://example.supabase.co' }, expected: /Refuse inherited hosted/ },
  ]) {
    const result = spawnSync(process.execPath, [runner, ...args], {
      env: { ...process.env, VERCEL: '', SUPABASE_URL: '', NEXT_PUBLIC_SUPABASE_URL: '', ...overrides },
      encoding: 'utf8', timeout: 10000,
    });
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, expected);
    assert.doesNotMatch(result.stdout, /Running local suite/);
  }
});
