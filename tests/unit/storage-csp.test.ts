import assert from 'node:assert/strict';
import test from 'node:test';
import { contentSecurityPolicy, storageConnectOrigin } from '../../src/lib/security/policy.ts';

test('Storage connect origin rejects credential/path/directive injection and non-HTTPS hosted targets',()=>{
  assert.equal(storageConnectOrigin('https://example.supabase.co'),'https://example.supabase.co');
  assert.equal(storageConnectOrigin('http://127.0.0.1:55721'),'http://127.0.0.1:55721');
  for(const url of [undefined,'https://user:pass@example.supabase.co','https://example.supabase.co/evil',
    'https://example.supabase.co?query=x','https://example.supabase.co; script-src *','http://evil.example','javascript:alert(1)']) {
    assert.equal(storageConnectOrigin(url),undefined);
  }
});
test('CSP adds only explicitly configured Storage/Turnstile origins without relaxing scripts',()=>{
  const nonce='testnonce12345';
  const base=contentSecurityPolicy(nonce,false);
  assert.doesNotMatch(base,/supabase|cloudflare/);
  const admin=contentSecurityPolicy(nonce,false,{storageOrigin:'https://example.supabase.co',turnstile:true});
  assert.match(admin,/connect-src 'self' https:\/\/example\.supabase\.co https:\/\/challenges\.cloudflare\.com/);
  assert.match(admin,/frame-src https:\/\/challenges\.cloudflare\.com/);
  assert.doesNotMatch(admin,/'unsafe-eval'|script-src[^;]*'unsafe-inline'|connect-src[^;]*\*/);
});
