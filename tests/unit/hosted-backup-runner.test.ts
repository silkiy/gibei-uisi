import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const runner=fileURLToPath(new URL('../../scripts/backup-hosted.mjs',import.meta.url));
function refused(args: string[],overrides: Record<string,string>,message: RegExp) {
  const result=spawnSync(process.execPath,[runner,...args],{encoding:'utf8',timeout:10000,
    env:{...process.env,ALLOW_HOSTED_BACKUP:'',HOSTED_PROJECT_REF:'',...overrides}});
  assert.notEqual(result.status,0);
  assert.match(result.stderr,message);
  assert.doesNotMatch(result.stdout,/Hosted backup:/);
}
test('hosted backup refuses to read operator credentials without explicit opt-in',()=>{
  refused([],{},/Explicit ALLOW_HOSTED_BACKUP=1 required/);
});
test('hosted backup refuses forwarded arguments and an unspecified target',()=>{
  refused(['--remote'],{ALLOW_HOSTED_BACKUP:'1'},/No forwarded arguments/);
  refused([],{ALLOW_HOSTED_BACKUP:'1'},/Explicit project reference required/);
});
