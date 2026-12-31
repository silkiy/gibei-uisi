import { assertReleaseApi } from '../support/local-target.mjs';
// Real production-browser maximum-size transport test, disposable local only.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { createClient } from '@supabase/supabase-js';
import { handleAssetDelete } from '../../src/lib/admin/asset-upload.ts';
import { requireAdmin } from '../../src/lib/admin/auth.ts';
import { openAdminEditors } from './admin-ui-helpers.mjs';

assert.ok(process.env.LOCAL_SUPABASE_FIXTURE);
const fixture=JSON.parse(readFileSync(process.env.LOCAL_SUPABASE_FIXTURE,'utf8'));
assertReleaseApi(fixture.apiUrl);
const base=process.env.LOCAL_APP_URL;
assert.equal(new URL(base).hostname,'127.0.0.1');
const {chromium}=await import(process.env.UI_PLAYWRIGHT_MODULE ? pathToFileURL(resolve(process.env.UI_PLAYWRIGHT_MODULE)).href : 'playwright');
const browser=await chromium.launch({channel: process.env.UI_BROWSER_CHANNEL || undefined,headless:true});
const page=await browser.newPage();
page.setDefaultTimeout(45000);
const admin=createClient(fixture.apiUrl,fixture.publishableKey,{auth:{persistSession:false,autoRefreshToken:false}});
const user=fixture.users.find((entry)=>entry.kind==='admin');
assert.ok(!(await admin.auth.signInWithPassword({email:user.email,password:user.password})).error);
const deps={requireAdmin,async createSupabaseServerClient(){return admin;},revalidatePath(){}};
const assets=new Set(),requests=[],errors=[];
page.on('pageerror',(error)=>errors.push(error.message));
page.on('request',(request)=>{
  const url=new URL(request.url());
  if (url.pathname.startsWith('/api/admin/assets') || url.pathname.startsWith('/storage/v1/object/upload/sign/')) {
    requests.push({origin:url.origin,path:url.pathname,method:request.method(),
      size:request.postDataBuffer()?.byteLength??0,headers:request.headers()});
  }
});
async function upload(widget,bytes,name,mime) {
  await widget.locator('input[type=file]').setInputFiles({name,mimeType:mime,buffer:bytes});
  await widget.getByLabel('Alt text wajib',{exact:true}).fill('Local maximum-size browser fixture');
  const [response]=await Promise.all([
    page.waitForResponse((r)=>new URL(r.url()).pathname==='/api/admin/assets/intents/finalize'&&r.request().method()==='POST'),
    widget.locator('button[type=submit]').click(),
  ]);
  assert.ok(response.ok(),'maximum browser upload/finalize succeeds');
  const value=await response.json();assets.add(value.id);
  assert.equal('bucket' in value,false);assert.equal('storagePath' in value,false);
  return value;
}
try {
  await page.goto(`${base}/admin/login`,{waitUntil:'networkidle'});
  await page.getByLabel('Email',{exact:true}).fill(user.email);
  await page.getByLabel('Password',{exact:true}).fill(user.password);
  await page.getByRole('button',{name:'Masuk',exact:true}).click();
  await page.waitForURL(`${base}/admin`);
  const png=Buffer.alloc(5*1024*1024);
  Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/lWQAAAAASUVORK5CYII=','base64').copy(png);
  const pdf=Buffer.alloc(20*1024*1024);pdf.write('%PDF-1.4\n%%EOF\n');
  for(const [bytes,name,mime,label] of [
    [png,'maximum.png','image/png','Sampul riset'],[pdf,'maximum.pdf','application/pdf','File riset'],
  ]) {
    await page.goto(`${base}/admin/riset`,{waitUntil:'networkidle'});
    await openAdminEditors(page);
    const add=page.getByRole('region',{name:'Tambah konten',exact:true});
    const widget=add.getByRole('region',{name:new RegExp(`^Unggah / ganti ${label.toLowerCase()} —`)});
    const created=await upload(widget,bytes,name,mime);
    await add.getByLabel(label,{exact:true}).selectOption(created.id);
    const replacement=await upload(widget,bytes,name,mime);
    assert.equal(replacement.id,created.id,'maximum replacement preserves identity');
    const streamed=await page.request.get(`${base}/api/assets/${created.id}`);
    assert.equal(streamed.status(),200);
    assert.equal((await streamed.body()).byteLength,bytes.length,'admin stream preserves maximum byte length');
    const row=await admin.from('assets').select('storage_path').eq('id',created.id).single();
    const stored=await admin.storage.from('admin-assets').download(row.data.storage_path);
    assert.ok(!stored.error);assert.deepEqual(Buffer.from(await stored.data.arrayBuffer()),bytes,'final object equals exact browser bytes');
  }
  const puts=requests.filter((r)=>r.method==='PUT');
  assert.equal(puts.length,4,'two creates and two replacements use direct Storage');
  for(const request of puts) {
    assert.equal(request.origin,fixture.apiUrl);
    assert.ok(request.path.startsWith('/storage/v1/object/upload/sign/admin-quarantine/'));
    assert.equal('authorization' in request.headers,false);
    assert.equal('cookie' in request.headers,false);
  }
  for(const request of requests.filter((r)=>r.origin===base&&r.method==='POST')) {
    assert.ok(request.size<4096,'Next receives only small metadata/finalize JSON');
    assert.match(request.path,/^\/api\/admin\/assets\/intents(?:\/finalize)?$/);
  }
  assert.deepEqual(errors,[]);
  console.log('PASS: real browser 5 MiB image/20 MiB PDF create+replace, exact byte readback/stream, small Next JSON and capability-only private PUT.');
} finally {
  await browser.close();
  for(const id of assets)assert.equal((await handleAssetDelete(new Request(`${base}/api/admin/assets`,{method:'DELETE'}),id,deps)).status,200);
  await admin.auth.signOut();
}
