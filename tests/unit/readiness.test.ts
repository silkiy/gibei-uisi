import assert from 'node:assert/strict';
import test from 'node:test';
import type { SupabaseClient } from '@supabase/supabase-js';
import { readinessResponse } from '../../src/lib/security/readiness.ts';
import { validateDeploymentConfig } from '../../src/lib/security/deployment-config.ts';

test('readiness accepts intentionally empty public data and returns no counts/config',async()=>{
  const names:string[]=[];
  const fake={from(name:string){names.push(name);return{select(){return{async limit(){return{data:[],error:null};}};}};}} as unknown as SupabaseClient;
  const response=await readinessResponse(()=>fake);
  assert.equal(response.status,200);assert.deepEqual(await response.json(),{status:'ok'});
  assert.equal(names.length,5);assert.equal(response.headers.get('cache-control'),'no-store');
});
test('readiness fails closed on provider/config errors without leaking details or fallback health',async()=>{
  const response=await readinessResponse(()=>{throw new Error('private config or token');});
  assert.equal(response.status,503);assert.deepEqual(await response.json(),{status:'unavailable'});
});
test('one failed or malformed table probe makes readiness unavailable',async()=>{
  for (const result of [{data:[],error:{message:'private provider detail'}},{data:null,error:null}]) {
    const fake={from(){return{select(){return{async limit(){return result;}};}};}} as unknown as SupabaseClient;
    const response=await readinessResponse(()=>fake);
    assert.equal(response.status,503);
    assert.deepEqual(await response.json(),{status:'unavailable'});
  }
});
test('release preflight rejects local bypass/targets, secret keys and dummy CAPTCHA',()=>{
  const valid={NEXT_PUBLIC_SUPABASE_URL:'https://example.supabase.co',
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY:`sb_publishable_${'x'.repeat(40)}`,
    NEXT_PUBLIC_TURNSTILE_SITE_KEY:'0x4AAAA-fixture-site-key',APP_ORIGIN:'https://gibei.example.edu'};
  assert.deepEqual(validateDeploymentConfig(valid),[]);
  assert.ok(validateDeploymentConfig({...valid,ADMIN_LOCAL_CAPTCHA_BYPASS:'1'}).includes('LOCAL_BYPASS_FORBIDDEN'));
  assert.ok(validateDeploymentConfig({...valid,NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY:`sb_secret_${'x'.repeat(40)}`}).includes('PUBLIC_KEY_INVALID'));
  assert.ok(validateDeploymentConfig({...valid,NEXT_PUBLIC_SUPABASE_URL:'http://127.0.0.1:55421'}).includes('SUPABASE_URL_INVALID'));
  assert.ok(validateDeploymentConfig({...valid,NEXT_PUBLIC_TURNSTILE_SITE_KEY:'1x00000000000000000000AA'}).includes('CAPTCHA_NOT_PRODUCTION_READY'));
});
