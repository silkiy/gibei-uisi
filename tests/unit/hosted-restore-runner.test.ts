import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const runner=fileURLToPath(new URL('../../scripts/restore-hosted-local.mjs',import.meta.url));
function refused(args: string[],overrides: Record<string,string>,message: RegExp) {
  const result=spawnSync(process.execPath,[runner,...args],{encoding:'utf8',timeout:10000,
    env:{...process.env,ALLOW_LOCAL_HOSTED_RESTORE:'',SUPABASE_URL:'',NEXT_PUBLIC_SUPABASE_URL:'',...overrides}});
  assert.notEqual(result.status,0);assert.match(result.stderr,message);
  assert.doesNotMatch(result.stdout,/Restore rehearsal:/);
}
test('restore rehearsal requires explicit local opt-in and one backup directory',()=>{
  refused([],{},/Explicit ALLOW_LOCAL_HOSTED_RESTORE=1 required/);
  refused([],{ALLOW_LOCAL_HOSTED_RESTORE:'1'},/Provide exactly one private backup directory/);
});
test('restore rehearsal refuses inherited hosted targets before touching archives or Docker',()=>{
  for(const name of ['SUPABASE_URL','NEXT_PUBLIC_SUPABASE_URL']) {
    refused(['.tools/does-not-exist'],{ALLOW_LOCAL_HOSTED_RESTORE:'1',[name]:'https://example.supabase.co'},/Inherited hosted target forbidden/);
  }
});
