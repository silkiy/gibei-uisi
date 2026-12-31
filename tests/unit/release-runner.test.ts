import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

for (const [file,optIn] of [
  ['release-local.mjs','ALLOW_LOCAL_RELEASE_TEST'],
  ['captcha-local.mjs','ALLOW_LOCAL_CAPTCHA_TEST'],
  ['admin-navigation-local.mjs','ALLOW_LOCAL_CAPTCHA_TEST'],
  ['admin-layout-local.mjs','ALLOW_LOCAL_ADMIN_LAYOUT_TEST'],
]) {
  const runner=fileURLToPath(new URL(`../integration/${file}`,import.meta.url));
  function refused(args: string[],overrides: Record<string,string>,message: RegExp) {
    const env={...process.env,[optIn]:'',SUPABASE_URL:'',NEXT_PUBLIC_SUPABASE_URL:'',
      VERCEL:'',LOCAL_SUPABASE_CLI:'must-never-execute',...overrides};
    const result=spawnSync(process.execPath,[runner,...args],{env,encoding:'utf8',timeout:10000});
    assert.notEqual(result.status,0);
    assert.match(result.stderr,message);
    assert.doesNotMatch(result.stderr,/must-never-execute|ENOENT/);
  }
  test(`${file} refuses missing opt-in and forwarded remote arguments`,()=>{
    refused([],{},/explicit.*opt-in/);
    refused(['--remote'],{[optIn]:'1'},/no forwarded CLI arguments/);
  });
  test(`${file} refuses inherited hosted URLs before creating a stack`,()=>{
    for(const key of ['SUPABASE_URL','NEXT_PUBLIC_SUPABASE_URL']) {
      refused([],{[optIn]:'1',[key]:'https://example.supabase.co'},/127\.0\.0\.1/);
    }
  });
}
