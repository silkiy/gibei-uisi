import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { closeSync, cpSync, mkdirSync, mkdtempSync, openSync, symlinkSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { chooseReleasePorts } from '../support/local-target.mjs';

assert.equal(process.argv.length, 2, 'Local performance rehearsal does not accept forwarded arguments');
assert.ok(!process.env.VERCEL, 'Local performance rehearsal must not run on a deployment');
const root = resolve('.');
const env = Object.fromEntries(Object.entries(process.env).filter(([name]) =>
  !/^(SUPABASE_|NEXT_PUBLIC_|TURNSTILE_|SMTP_|PG|DATABASE_URL|ADMIN_|VERCEL|APP_ORIGIN|UI_|CHROME_PATH)/i.test(name)));
env.NODE_ENV = 'production';
env.NEXT_TELEMETRY_DISABLED = '1';
mkdirSync(resolve('.tools'), { recursive: true });
mkdirSync(resolve('artifacts/local-performance'), { recursive: true });
const build = mkdtempSync(resolve('.tools/performance-build-'));
const directory = mkdtempSync(resolve('artifacts/local-performance/run-'));
const result = { status: 'running', build, browser: 'Pinned Playwright Chromium; no channel or executable override',
  dataset: 'Public fallback examples; no provider at build or runtime', checks: [] };
let app;
let appLog;

function run(args, name, extra = {}) {
  const file = openSync(resolve(directory, `${name}.log`), 'w');
  try {
    const command = spawnSync(process.execPath, args, {
      cwd: name === 'build' ? build : root, env: { ...env, ...extra },
      stdio: ['ignore', file, file], timeout: name === 'build' ? 600000 : 900000,
    });
    result.checks.push({ name, status: command.status, error: command.error?.message });
    assert.equal(command.status, 0, `${name} failed; inspect ${resolve(directory, `${name}.log`)}`);
    console.log(`PASS: ${name}`);
  } finally { closeSync(file); }
}

try {
  for (const name of ['src', 'public', 'package.json', 'pnpm-lock.yaml', 'next.config.mjs',
    'postcss.config.mjs', 'tsconfig.json', 'next-env.d.ts', '.gitignore']) {
    cpSync(resolve(name), resolve(build, name), { recursive: true });
  }
  symlinkSync(resolve('node_modules'), resolve(build, 'node_modules'), process.platform === 'win32' ? 'junction' : 'dir');
  run([resolve('node_modules/next/dist/bin/next'), 'build', '--webpack'], 'build');
  run([resolve('node_modules/typescript/bin/tsc'), '--noEmit', '--project', resolve(build, 'tsconfig.json')], 'typecheck');
  const { app: port } = await chooseReleasePorts();
  const base = `http://127.0.0.1:${port}`;
  result.origin = base;
  appLog = openSync(resolve(directory, 'server.log'), 'w');
  app = spawn(process.execPath, [resolve('node_modules/next/dist/bin/next'), 'start', '--hostname', '127.0.0.1', '--port', String(port)],
    { cwd: build, env, stdio: ['ignore', appLog, appLog] });
  let ready = false;
  for (let attempt = 0; attempt < 100; attempt++) {
    try {
      const response = await fetch(base, { signal: AbortSignal.timeout(2000) });
      await response.arrayBuffer();
      ready = response.status === 200;
    } catch { /* Startup is bounded below. */ }
    if (ready || app.exitCode !== null) break;
    await new Promise((accept) => setTimeout(accept, 250));
  }
  assert.ok(ready, 'Disposable performance server did not start');
  const extra = { UI_BASE_URL: base, UI_METRICS_DATASET: result.dataset };
  run([resolve('tests/browser/beranda.mjs')], 'public-ui', extra);
  run([resolve('tests/browser/local-metrics.mjs')], 'metrics', extra);
  result.status = 'passed';
} catch (error) {
  result.status = 'failed';
  result.error = error.message;
  process.exitCode = 1;
} finally {
  if (app?.pid && app.exitCode === null) {
    if (process.platform === 'win32') spawnSync('taskkill', ['/PID', String(app.pid), '/T', '/F'], { stdio: 'ignore' });
    else {
      const exited = new Promise((accept) => app.once('exit', accept));
      app.kill('SIGTERM');
      await exited;
    }
  }
  if (appLog !== undefined) closeSync(appLog);
  writeFileSync(resolve(directory, 'result.json'), JSON.stringify(result, null, 2));
  console.log(JSON.stringify({ directory, ...result }));
}
