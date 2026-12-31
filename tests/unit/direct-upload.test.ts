import assert from 'node:assert/strict';
import test from 'node:test';
import { uploadAssetDirect } from '../../src/lib/admin/direct-upload.ts';

const id='00000000-0000-4000-8000-000000000001';
const input={requestKey:id,kind:'image' as const,alt:'Test alt',caption:null,title:null,assetId:null};
test('browser transport sends only small JSON to Next and bytes only to the signed quarantine origin',async()=>{
  const calls:Array<{url:string;init:RequestInit|undefined}>=[];
  const fake=async(url: string|URL|Request,init?:RequestInit)=>{
    calls.push({url:String(url),init});
    if(calls.length===1)return Response.json({intentId:id,uploadUrl:'https://test.supabase.co/storage/v1/object/upload/sign/admin-quarantine/test?token=fixture'});
    return Response.json({id});
  };
  const file=new File([new Uint8Array(1024)],'test.png',{type:'image/png'});
  const response=await uploadAssetDirect(file,input,{supabaseUrl:'https://test.supabase.co',publishableKey:'public-fixture',fetchImpl:fake});
  assert.equal(response.ok,true);assert.equal(calls.length,3);
  assert.equal(calls[0].url,'/api/admin/assets/intents');
  assert.ok(typeof calls[0].init?.body==='string'&&calls[0].init.body.length<2048);
  assert.equal(calls[1].init?.body,file);
  assert.equal(calls[1].init?.credentials,'omit');
  assert.equal(new Headers(calls[1].init?.headers).has('authorization'),false);
  assert.equal(calls[2].url,'/api/admin/assets/intents/finalize');
  assert.deepEqual(JSON.parse(calls[2].init?.body as string),{intentId:id});
});
test('browser transport refuses a signed URL for another origin and never sends file/session there',async()=>{
  let count=0;
  const fake=async()=>{count++;return Response.json({intentId:id,uploadUrl:'https://evil.example/upload'});};
  await assert.rejects(uploadAssetDirect(new File(['x'],'test.png'),input,
    {supabaseUrl:'https://test.supabase.co',publishableKey:'public-fixture',fetchImpl:fake}));
  assert.equal(count,1);
});
test('lost upload response resumes through finalization without a second PUT',async()=>{
  const calls:string[]=[];
  const fake=async(url:string|URL|Request)=>{
    calls.push(String(url));
    return Response.json(calls.length===1?{intentId:id,uploaded:true}:{id});
  };
  await uploadAssetDirect(new File(['x'],'test.png'),input,{supabaseUrl:'https://test.supabase.co',publishableKey:'public-fixture',fetchImpl:fake});
  assert.deepEqual(calls,['/api/admin/assets/intents','/api/admin/assets/intents/finalize']);
});
test('denied intent is returned unchanged without attempting Storage or finalize',async()=>{
  let count=0;
  const fake=async()=>{count++;return Response.json({error:'Denied'},{status:403});};
  const response=await uploadAssetDirect(new File(['x'],'test.png'),input,{
    supabaseUrl:'https://test.supabase.co',publishableKey:'public-fixture',fetchImpl:fake});
  assert.equal(response.status,403);assert.equal(count,1);
});
test('failed direct PUT never starts finalization and can be retried with the same request key',async()=>{
  const calls:string[]=[];
  const fake=async(url:string|URL|Request)=>{
    calls.push(String(url));
    return calls.length===1
      ? Response.json({intentId:id,uploadUrl:'https://test.supabase.co/storage/v1/object/upload/sign/admin-quarantine/test?token=fixture'})
      : new Response(null,{status:503});
  };
  await assert.rejects(uploadAssetDirect(new File(['x'],'test.png'),input,{
    supabaseUrl:'https://test.supabase.co',publishableKey:'public-fixture',fetchImpl:fake}),/Retry the same file/);
  assert.equal(calls.length,2);
});
