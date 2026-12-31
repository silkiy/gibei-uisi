import assert from 'node:assert/strict';
import test from 'node:test';
import { resolveLoginCaptcha } from '../../src/lib/security/auth-captcha.ts';

test('hosted login CAPTCHA fails closed without a valid public site key', () => {
  for (const siteKey of [undefined, '', ' ', 'invalid key', 'x'.repeat(101)]) {
    assert.deepEqual(resolveLoginCaptcha({ siteKey, supabaseUrl: 'https://example.supabase.co' }),
      { kind: 'unavailable' });
  }
});

test('configured Turnstile uses only the public site key', () => {
  assert.deepEqual(resolveLoginCaptcha({ siteKey: '0x4AAAA-fixture-site-key',
    supabaseUrl: 'https://example.supabase.co' }),
  { kind: 'turnstile', siteKey: '0x4AAAA-fixture-site-key' });
});

test('official dummy Turnstile keys are accepted only on loopback outside Vercel',()=>{
  const siteKey='1x00000000000000000000AA';
  assert.equal(resolveLoginCaptcha({siteKey,supabaseUrl:'http://127.0.0.1:55721'}).kind,'turnstile');
  assert.equal(resolveLoginCaptcha({siteKey,supabaseUrl:'https://example.supabase.co'}).kind,'unavailable');
  assert.equal(resolveLoginCaptcha({siteKey,supabaseUrl:'http://127.0.0.1:55721',vercel:'1'}).kind,'unavailable');
});

test('CAPTCHA bypass requires explicit opt-in and a loopback-only non-Vercel test target', () => {
  assert.deepEqual(resolveLoginCaptcha({ supabaseUrl: 'http://127.0.0.1:55421' }), { kind: 'unavailable' });
  assert.deepEqual(resolveLoginCaptcha({ supabaseUrl: 'http://127.0.0.1:55421', localBypass: '1' }),
    { kind: 'local' });
  for (const supabaseUrl of ['https://example.supabase.co', 'http://127.0.0.1.evil.example',
    'http://user:pass@127.0.0.1', 'not-a-url', undefined]) {
    assert.deepEqual(resolveLoginCaptcha({ supabaseUrl, localBypass: '1' }), { kind: 'unavailable' });
  }
  assert.deepEqual(resolveLoginCaptcha({ supabaseUrl: 'http://127.0.0.1:55421', localBypass: '1',
    vercel: '1', siteKey: '1x00000000000000000000AA' }), { kind: 'unavailable' });
});
