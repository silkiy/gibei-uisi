import assert from 'node:assert/strict';
import test from 'node:test';
import { summarizeTestFailure } from '../support/failure-summary.mjs';

test('child failure summaries retain only a known category, operation and expected test location', () => {
  const summary = summarizeTestFailure('editorial-browser', "locator.waitFor: Timeout exceeded\n    at upload (/home/runner/repo/tests/integration/editorial-browser.mjs:65:14)\n    name: 'TimeoutError'");
  assert.deepEqual(summary, { stage: 'editorial-browser', error: 'TimeoutError', operation: 'locator.waitFor',
    frames: [{ file: 'tests/integration/editorial-browser.mjs', line: 65, column: 14 }] });
});

test('child failure summaries never echo credential, cookie, locator or assertion values', () => {
  const privateValues = ['private-test-password', 'private-test-cookie', 'private-test-token', 'private-user@example.test'];
  const stderr = `AssertionError: actual ${privateValues.join(' ')}\nlocator.fill: ${privateValues[0]}\n at /private/${privateValues[2]}.mjs:9:2`;
  const summary = summarizeTestFailure('editorial-browser', stderr);
  assert.equal(summary.error, 'AssertionError');
  assert.equal(summary.operation, 'locator.fill');
  assert.deepEqual(summary.frames, []);
  for (const value of privateValues) assert.ok(!JSON.stringify(summary).includes(value));
});

test('child failure summaries normalize Windows locations and discard invalid stage names', () => {
  assert.deepEqual(summarizeTestFailure('editorial-browser', 'at C:\\repo\\tests\\integration\\editorial-browser.mjs:10:2').frames,
    [{ file: 'tests/integration/editorial-browser.mjs', line: 10, column: 2 }]);
  assert.deepEqual(summarizeTestFailure('private/stage', undefined), {
    stage: 'unknown', error: 'UnknownError', operation: null, frames: [],
  });
});

test('public UI failures retain only the fixed browser suite and helper locations', () => {
  const summary = summarizeTestFailure('public-ui', 'AssertionError: private-value\n at /repo/tests/browser/font-loading.mjs:12:10\n at /repo/tests/browser/beranda.mjs:59:24\n at /private/secret.mjs:1:1');
  assert.deepEqual(summary.frames, [
    { file: 'tests/browser/font-loading.mjs', line: 12, column: 10 },
    { file: 'tests/browser/beranda.mjs', line: 59, column: 24 },
  ]);
  assert.ok(!JSON.stringify(summary).includes('private-value'));
  assert.ok(!JSON.stringify(summary).includes('secret'));
});
