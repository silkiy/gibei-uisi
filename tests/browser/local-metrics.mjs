import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { chromium } from 'playwright';
import pa11y from 'pa11y';

const base = new URL(process.env.UI_BASE_URL || 'http://127.0.0.1:3000');
assert.ok(base.protocol === 'http:' && base.hostname === '127.0.0.1' &&
  !base.username && !base.password && base.pathname === '/' && !base.search && !base.hash,
'Metrics are restricted to a disposable 127.0.0.1 HTTP origin');
const parent = resolve('artifacts/local-metrics');
mkdirSync(parent, { recursive: true });
const directory = mkdtempSync(resolve(parent, 'run-'));
const require = createRequire(import.meta.url);
const lighthouse = require.resolve('lighthouse/cli/index.js');
const chromePath = process.env.CHROME_PATH || chromium.executablePath();
const result = { source: 'Local lab; no field INP data', dataset: process.env.UI_METRICS_DATASET || 'unspecified local dataset', pa11y: [], lighthouse: [] };
try {
  for (const path of ['/', '/admin/login']) {
    const report = await pa11y(`${base.origin}${path}`, {
      standard: 'WCAG2AA', runners: ['htmlcs'], timeout: 45000,
      chromeLaunchConfig: { executablePath: chromePath, args: ['--no-sandbox'] },
    });
    result.pa11y.push({ path, issues: report.issues });
    assert.equal(report.issues.length, 0, `Pa11y issues on ${path}`);
  }
  for (let run = 1; run <= 3; run++) {
    const file = resolve(directory, `lighthouse-${run}.json`);
    const command = spawnSync(process.execPath, [lighthouse, base.origin,
      '--output=json', `--output-path=${file}`, '--chrome-flags=--headless --no-sandbox', '--quiet'], {
      env: { ...process.env, CHROME_PATH: chromePath }, encoding: 'utf8', timeout: 240000,
    });
    assert.equal(command.status, 0, 'Lighthouse must produce a valid report');
    const report = JSON.parse(readFileSync(file, 'utf8'));
    const entry = { run, version: report.lighthouseVersion, browser: report.environment.hostUserAgent,
      benchmarkIndex: report.environment.benchmarkIndex, score: report.categories.performance.score * 100,
      lcp: report.audits['largest-contentful-paint'].numericValue,
      cls: report.audits['cumulative-layout-shift'].numericValue,
      tbt: report.audits['total-blocking-time'].numericValue,
      speedIndex: report.audits['speed-index'].numericValue,
      observedTtfb: report.audits.metrics.details.items[0].timeToFirstByte,
      warnings: report.runWarnings };
    result.lighthouse.push(entry);
    console.log(JSON.stringify(entry));
  }
  const median = (key) => result.lighthouse.map((run) => run[key]).sort((a, b) => a - b)[1];
  result.median = Object.fromEntries(['score', 'lcp', 'cls', 'tbt', 'speedIndex', 'observedTtfb'].map((key) => [key, median(key)]));
  result.status = result.median.score >= 90 ? 'passed' : 'performance-budget-not-met';
  if (result.status !== 'passed') process.exitCode = 1;
} catch (error) {
  result.status = 'failed';
  result.error = error.message;
  process.exitCode = 1;
} finally {
  writeFileSync(resolve(directory, 'result.json'), JSON.stringify(result, null, 2));
  console.log(JSON.stringify({ directory, status: result.status, median: result.median, pa11yIssues: result.pa11y.map((entry) => entry.issues.length) }));
}
