import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const runner=fileURLToPath(new URL('../../scripts/diagnose-preview-navigation.mjs',import.meta.url));
test('interactive Preview diagnosis refuses missing opt-in or forwarded arguments before loading private inputs',()=>{
  for(const [args,optIn,message] of [
    [[],'',/Explicit Preview navigation diagnosis opt-in required/],
    [['--production'],'1',/No forwarded arguments/],
  ] as const) {
    const result=spawnSync(process.execPath,[runner,...args],{env:{...process.env,
      ALLOW_PREVIEW_NAVIGATION_DIAGNOSIS:optIn},encoding:'utf8',timeout:10000});
    assert.notEqual(result.status,0);
    assert.match(result.stderr,message);
    assert.doesNotMatch(result.stdout,/Chrome uji siap|loginPassed/);
  }
});
