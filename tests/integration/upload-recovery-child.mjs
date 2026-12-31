// Fresh-process recovery for the generated quarantine proof stack only.
import assert from 'node:assert/strict';
import { createClient } from '@supabase/supabase-js';
import { reconcileUploadIntents } from '../../src/lib/admin/upload-intent-store.ts';

assert.equal(process.env.ALLOW_LOCAL_UPLOAD_RECOVERY,'1');
assert.equal(process.env.RECOVERY_API,'http://127.0.0.1:55721');
assert.equal(process.argv.length,2);
const client=createClient(process.env.RECOVERY_API,process.env.RECOVERY_KEY,{
  auth:{persistSession:false,autoRefreshToken:false},
  global:{headers:{Authorization:`Bearer ${process.env.RECOVERY_ACCESS_TOKEN}`}},
});
const result=await reconcileUploadIntents(client);
assert.equal(result.failed,0,'fresh-process recovery must verify cleanup');
console.log(JSON.stringify(result));
