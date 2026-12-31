import test from 'node:test';
import assert from 'node:assert/strict';
import { parseLoginInput, loginFailureMessage } from '../../src/lib/admin/login.ts';

function form() {
  const value = new FormData();
  value.set('email', ' admin@example.test ');
  value.set('password', 'A local test value');
  return value;
}
test('login accepts only bounded credentials, not duplicate or caller-controlled session fields', () => {
  assert.deepEqual(parseLoginInput(form()), { email: 'admin@example.test', password: 'A local test value' });
  for (const key of ['email', 'password']) {
    const value = form(); value.append(key, 'duplicate');
    assert.equal(parseLoginInput(value), null);
  }
  for (const [key, bad] of [['email', 'bad'], ['password', 'x'.repeat(1025)], ['role', 'admin'], ['redirect', 'https://evil.example']]) {
    const value = form(); value.set(key, bad);
    assert.equal(parseLoginInput(value), null);
  }
});
test('provider throttling has a safe retry message, without leaking account or provider errors', () => {
  assert.match(loginFailureMessage({ status: 429, message: 'private' }), /Terlalu banyak/);
  for (const error of [null, {}, { status: 400, message: 'private database details' }]) {
    assert.equal(loginFailureMessage(error), 'Email atau password salah.');
  }
});

test('CAPTCHA-required login rejects a missing token before contacting Auth', () => {
  assert.equal(parseLoginInput(form(), { requireCaptcha: true }), null);
});

test('login forwards a bounded CAPTCHA token through Supabase password options', () => {
  const value = form(); value.set('captchaToken', 'opaque.test-token_123');
  assert.deepEqual(parseLoginInput(value, { requireCaptcha: true }), {
    email: 'admin@example.test', password: 'A local test value',
    options: { captchaToken: 'opaque.test-token_123' },
  });
});

test('login rejects duplicate, file, whitespace, control and oversized CAPTCHA tokens', () => {
  const duplicate = form(); duplicate.append('captchaToken', 'one'); duplicate.append('captchaToken', 'two');
  assert.equal(parseLoginInput(duplicate, { requireCaptcha: true }), null);
  for (const token of ['', ' ', ' token', 'token\nsuffix', 'x'.repeat(2049), new File(['x'], 'token.txt')]) {
    const value = form(); value.set('captchaToken', token);
    assert.equal(parseLoginInput(value, { requireCaptcha: true }), null);
  }
});
