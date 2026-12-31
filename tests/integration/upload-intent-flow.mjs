// Called only by the generated 55721 disposable stack driver.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { requireAdmin } from '../../src/lib/admin/auth.ts';
import { handleAssetDelete } from '../../src/lib/admin/asset-upload.ts';
import { handleUploadIntent, handleUploadFinalize } from '../../src/lib/admin/upload-intent-handlers.ts';
import { serveAsset } from '../../src/lib/admin/assets.ts';

export async function verifyUploadIntentFlow({ admin, anonymous, outsider, api, key, localSql }) {
  assert.equal(api,'http://127.0.0.1:55721','new local proof stack only');
  const deps=(client=admin)=>({requireAdmin,async createSupabaseServerClient(){return client;},revalidatePath(){},supabaseUrl:api});
  const request=(body)=>new Request('http://127.0.0.1/api/admin/assets/intents',{
    method:'POST',headers:{'content-type':'application/json',origin:'http://127.0.0.1'},body:JSON.stringify(body),
  });
  const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/lWQAAAAASUVORK5CYII=','base64');
  const ids=new Set();
  async function begin(bytes=png,assetId=null,name='image.png',kind='image',mime='image/png') {
    const input={requestKey:randomUUID(),name,kind,mime,size:bytes.length,alt:'Local intent fixture',assetId};
    const response=await handleUploadIntent(request(input),deps());
    assert.equal(response.status,201,'intent should begin');
    const intent=await response.json();
    assert.ok(intent.intentId && intent.uploadUrl);
    return {...intent,input,bytes};
  }
  async function put(intent) {
    const response=await fetch(intent.uploadUrl,{method:'PUT',headers:{apikey:key,'content-type':intent.input.mime},body:intent.bytes});
    assert.equal(response.ok,true,'direct quarantine PUT');
    await response.arrayBuffer();
  }
  async function finalize(intent,client=admin) {
    return handleUploadFinalize(request({intentId:intent.intentId}),deps(client));
  }
  async function remove(id) {
    const response=await handleAssetDelete(new Request('http://127.0.0.1/api/admin/assets',{method:'DELETE'}),id,deps());
    assert.equal(response.status,200,'unreferenced fixture delete');
    ids.delete(id);
  }
  let researchId;
  try {
    for(const client of [anonymous,outsider]) {
      assert.equal((await handleUploadIntent(request({}),deps(client))).status,403);
      assert.equal((await handleUploadFinalize(request({intentId:randomUUID()}),deps(client))).status,403);
    }
    const first=await begin();
    const replay=await handleUploadIntent(request(first.input),deps());
    assert.equal((await replay.json()).intentId,first.intentId,'begin request replay uses same durable identity');
    await put(first);
    const afterPut=await handleUploadIntent(request(first.input),deps());
    assert.equal((await afterPut.json()).uploaded,true,'lost PUT response resumes existing quarantine without overwriting');
    const applied=await finalize(first);
    assert.equal(applied.status,201,'validated create');
    const asset=await applied.json(); ids.add(asset.id);
    assert.equal('storagePath' in asset,false);
    assert.equal('bucket' in asset,false);
    assert.equal((await finalize(first)).status,201,'lost-response finalize replay succeeds');
    assert.equal((await anonymous.from('assets').select('id').eq('id',asset.id)).data.length,0,'unreferenced asset remains private');

    const replacement=await begin(png,asset.id);
    await put(replacement);
    const replaced=await finalize(replacement);
    assert.equal(replaced.status,200);
    assert.equal((await replaced.json()).id,asset.id,'replacement preserves ID');
    const a=await begin(png,asset.id),b=await begin(png,asset.id);
    await Promise.all([put(a),put(b)]);
    const results=await Promise.all([finalize(a),finalize(b)]);
    assert.deepEqual(results.map((r)=>r.status).sort(),[200,409],'exactly one concurrent replacement wins');
    const current=await admin.from('assets').select('storage_path').eq('id',asset.id).single();
    assert.ok(!current.error);
    assert.equal((await admin.storage.from('admin-assets').exists(current.data.storage_path)).data,true,'winner bytes remain');
    console.log('PASS: real intent create/replay, private DTO, replacement identity and concurrent stale loser cleanup.');

    const bad=await begin(Buffer.from('<script>invalid</script>'));
    await put(bad);
    assert.equal((await finalize(bad)).status,400,'spoofed PNG rejected before publication');
    const badRow=await admin.from('asset_upload_intents').select('state,cleaned_at').eq('id',bad.intentId).single();
    assert.equal(badRow.data.state,'retired'); assert.ok(badRow.data.cleaned_at);

    const lost=await begin(); await put(lost);
    const ackLost=new Proxy(admin,{get(target,property){
      if(property==='rpc') return async (name,args)=>{
        const result=await target.rpc(name,args);
        return name==='apply_asset_upload' && result.data===true ? {data:null,error:{message:'fixture acknowledgement lost'}} : result;
      };
      const value=Reflect.get(target,property); return typeof value==='function'?value.bind(target):value;
    }});
    const recovered=await finalize(lost,ackLost);
    assert.equal(recovered.status,201,'committed upload survives acknowledgement loss');
    ids.add((await recovered.json()).id);
    console.log('PASS: invalid bytes never publish; lost COMMIT acknowledgement resolves from durable applied journal.');

    async function recoverInFreshProcess() {
      const session=await admin.auth.getSession();
      assert.ok(session.data.session);
      const result=spawnSync(process.execPath,[fileURLToPath(new URL('./upload-recovery-child.mjs',import.meta.url))],{
        env:{...process.env,ALLOW_LOCAL_UPLOAD_RECOVERY:'1',RECOVERY_API:api,RECOVERY_KEY:key,
          RECOVERY_ACCESS_TOKEN:session.data.session.access_token},
        encoding:'utf8',timeout:30000,
      });
      assert.equal(result.status,0,'fresh-process recovery failed; private session is never printed');
      return JSON.parse(result.stdout);
    }
    // Simulate a process disappearing after final-byte write but before apply.
    // Only the disposable driver can advance the lease through direct local SQL.
    const crashed=await begin();await put(crashed);
    const claim=await admin.rpc('claim_asset_upload',{p_id:crashed.intentId});
    assert.ok(!claim.error);assert.equal(claim.data.length,1);
    const pending=claim.data[0];
    assert.ok(!(await admin.storage.from('admin-assets').upload(pending.final_path,png,{contentType:'image/png',upsert:false})).error);
    assert.equal((await recoverInFreshProcess()).processed,0,'live claim must not be retired by recovery');
    assert.equal((await admin.storage.from('admin-assets').exists(pending.final_path)).data,true);
    localSql(`update public.asset_upload_intents set claim_expires_at=clock_timestamp()-interval '1 second' where id='${crashed.intentId}'::uuid;`);
    assert.equal((await recoverInFreshProcess()).completed,1);
    for(const [bucket,path] of [['admin-quarantine',pending.quarantine_path],['admin-assets',pending.final_path]]) {
      assert.equal((await admin.storage.from(bucket).exists(path)).data,false,'expired abandoned bytes must be absent');
    }
    assert.equal((await finalize(crashed)).status,409,'retired claim cannot publish after recovery');
    assert.equal((await admin.from('assets').select('id').eq('id',pending.asset_id)).data.length,0);
    const abandoned=await begin();await put(abandoned);
    localSql(`update public.asset_upload_intents set expires_at=clock_timestamp()-interval '1 second' where id='${abandoned.intentId}'::uuid;`);
    assert.equal((await recoverInFreshProcess()).completed,1,'receiving expiry survives process loss too');
    assert.equal((await recoverInFreshProcess()).processed,0,'recovery replay is idempotent');
    console.log('PASS: fresh-process recovery preserves a live lease, retires expired claimed/receiving uploads, removes abandoned final/quarantine bytes and denies late finalize.');

    const partial=await begin();await put(partial);
    const cleanupDown=new Proxy(admin,{get(target,property){
      if(property==='storage')return {from(bucket){
        const storage=target.storage.from(bucket);
        return new Proxy(storage,{get(store,operation){
          if(operation==='remove')return async()=>({data:null,error:{message:'fixture cleanup outage'}});
          const value=Reflect.get(store,operation);return typeof value==='function'?value.bind(store):value;
        }});
      }};
      const value=Reflect.get(target,property);return typeof value==='function'?value.bind(target):value;
    }});
    const incomplete=await finalize(partial,cleanupDown);
    assert.equal(incomplete.status,500,'applied upload reports cleanup outage, not false full success');
    const saved=await incomplete.json();assert.equal(saved.applied,true);ids.add(saved.asset.id);
    const partialRow=await admin.from('asset_upload_intents').select('state,cleaned_at,final_path').eq('id',partial.intentId).single();
    assert.equal(partialRow.data.state,'applied');assert.equal(partialRow.data.cleaned_at,null,'cleanup journal stays durable');
    assert.equal((await recoverInFreshProcess()).completed,1,'another process retries the cleanup journal');
    const kept=await admin.storage.from('admin-assets').download(partialRow.data.final_path);
    assert.ok(!kept.error);assert.deepEqual(Buffer.from(await kept.data.arrayBuffer()),png,'reconciliation must not delete applied byte');
    console.log('PASS: applied cleanup outage returns partial outcome, retains journal and recovers in a new process without deleting the active object.');

    const pdf=new Uint8Array(20*1024*1024); pdf.set(new TextEncoder().encode('%PDF-1.4\n%%EOF\n'));
    const large=await begin(pdf,null,'maximum.pdf','pdf','application/pdf'); await put(large);
    const pdfResponse=await finalize(large); assert.equal(pdfResponse.status,201,'20 MiB validated upload');
    const pdfAsset=await pdfResponse.json(); ids.add(pdfAsset.id);
    researchId=`intent-${randomUUID()}`;
    assert.ok(!(await admin.from('research').insert({id:researchId,category:'Test',date:'2026-12-18',title:'Test',
      description:'Test',author:'Test',action_label:'Read',file_asset_id:pdfAsset.id,status:'published',sort_order:999})).error);
    const served=await serveAsset(anonymous,pdfAsset.id);
    assert.ok(served); assert.equal(served.status,200);
    assert.equal((await served.arrayBuffer()).byteLength,pdf.byteLength,'published PDF streams all bytes');
    assert.ok(!(await admin.from('research').update({status:'draft'}).eq('id',researchId)).error);
    assert.equal(await serveAsset(anonymous,pdfAsset.id),null,'unpublish removes public access');
    assert.ok(!(await admin.from('research').delete().eq('id',researchId)).error); researchId=undefined;
    console.log('PASS: actual 20 MiB quarantine→validated final→public stream, then unpublish denial.');
  } finally {
    if(researchId) await admin.from('research').delete().eq('id',researchId);
    for(const id of ids) await remove(id);
  }
  const unfinished=await admin.from('asset_upload_intents').select('id').is('cleaned_at',null);
  assert.ok(!unfinished.error); assert.equal(unfinished.data.length,0,'no unfinished application intents');
}
