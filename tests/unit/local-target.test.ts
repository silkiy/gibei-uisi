import assert from 'node:assert/strict';
import test from 'node:test';
import { assertReleaseApi, releaseApiUrl, releasePortBase } from '../support/local-target.mjs';

test('release fixtures require an explicit exact loopback origin and reject inherited hosted targets', () => {
  assert.throws(() => releaseApiUrl({}), /supplied by the disposable/);
  const env = { GIBEI_RELEASE_API_URL: 'http://127.0.0.1:30421' };
  assert.equal(releaseApiUrl(env), 'http://127.0.0.1:30421');
  assert.doesNotThrow(() => assertReleaseApi('http://127.0.0.1:30421', env));
  assert.throws(() => assertReleaseApi('http://127.0.0.1:30431', env), /match this disposable/);
  for (const raw of ['https://project.supabase.co', 'http://localhost:30421', 'http://127.0.0.1',
    'http://user:password@127.0.0.1:30421', 'http://127.0.0.1:30421/rest',
    'http://127.0.0.1:30421?target=hosted', 'http://127.0.0.1:30421#target']) {
    assert.throws(() => releaseApiUrl({ GIBEI_RELEASE_API_URL: raw }), /127\.0\.0\.1/);
  }
});

test('explicit port configuration accepts bounded decimal blocks only', () => {
  assert.equal(releasePortBase('30420'), 30420);
  for (const value of ['', '80', '99999', '65535', '1e4', '030420', '-30420', '30420;--remote']) {
    assert.throws(() => releasePortBase(value), /GIBEI_TEST_PORT_BASE/);
  }
});
