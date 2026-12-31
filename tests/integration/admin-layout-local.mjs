// UI geometry only: original admin components + inert example props in a
// disposable loopback build. No Auth/CRUD claim; no credentials, DB or Docker.
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, openSync, closeSync, writeFileSync, symlinkSync } from 'node:fs';
import { createServer } from 'node:net';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { checkAdminSpacing } from '../browser/admin-spacing.mjs';

assert.equal(process.env.ALLOW_LOCAL_ADMIN_LAYOUT_TEST,'1','explicit local layout test opt-in required');
assert.equal(process.argv.length,2,'no forwarded CLI arguments');
for(const name of ['SUPABASE_URL','NEXT_PUBLIC_SUPABASE_URL']) {
  assert.ok(!process.env[name]||new URL(process.env[name]).hostname==='127.0.0.1','127.0.0.1 target required');
}
const root=resolve('.');
const workdir=mkdtempSync(join(root,'.tools/admin-layout-'));
const build=join(workdir,'app');mkdirSync(build);
const port=createServer();
await new Promise((ok,bad)=>{port.once('error',bad);port.listen(3110,'127.0.0.1',ok);});
await new Promise((ok,bad)=>port.close((error)=>error?bad(error):ok()));
for(const name of ['src','public','package.json','pnpm-lock.yaml','next.config.mjs','tsconfig.json','postcss.config.mjs']) {
  cpSync(join(root,name),join(build,name),{recursive:true});
}
symlinkSync(join(root,'node_modules'),join(build,'node_modules'),'junction');
cpSync(join(root,'tests/fixtures/admin-layout-page.tsx'),join(build,'src/app/admin/(protected)/[[...section]]/page.tsx'));
writeFileSync(join(build,'src/app/admin/(protected)/layout.tsx'),
  "import type {ReactNode} from 'react'; export default function LocalLayout({children}:{children:ReactNode}){return children;}\n");
const env=Object.fromEntries(Object.entries(process.env).filter(([name])=>
  !/^(SUPABASE_|NEXT_PUBLIC_|TURNSTILE_|SMTP_|PG|DATABASE_URL|ADMIN_|VERCEL)/i.test(name)));
env.NODE_ENV='production';env.ADMIN_LAYOUT_FIXTURE='loopback-only';
const next=join(root,'node_modules/next/dist/bin/next');
const built=spawnSync(process.execPath,[next,'build','--webpack'],{cwd:build,env,encoding:'utf8',timeout:600000,maxBuffer:8*1024*1024});
writeFileSync(join(workdir,'build-private.log'),`${built.stdout??''}\n${built.stderr??''}`,{mode:0o600});
assert.equal(built.status,0,'UI fixture production build failed; inspect private evidence');
const fd=openSync(join(workdir,'app-private.log'),'a');
const app=spawn(process.execPath,[next,'start','--hostname','127.0.0.1','--port','3110'],{cwd:build,env,stdio:['ignore',fd,fd]});
let browser,page,failure;
const result={kind:'ui-only-no-auth-or-crud-proof',checks:[],pageErrors:[]};
try {
  const base='http://127.0.0.1:3110';
  const deadline=Date.now()+45000;let ready=false;
  while(Date.now()<deadline) {
    if(app.exitCode!==null)break;
    try{const response=await fetch(`${base}/admin/divisi`,{signal:AbortSignal.timeout(3000)});ready=response.status===200;await response.arrayBuffer();}catch{/* bounded startup */}
    if(ready)break;
    await new Promise((ok)=>setTimeout(ok,250));
  }
  assert.ok(ready,'UI-only fixture startup failed');
  const {chromium}=await import(process.env.UI_PLAYWRIGHT_MODULE?pathToFileURL(resolve(process.env.UI_PLAYWRIGHT_MODULE)).href:'playwright');
  const {default:AxeBuilder}=await import(process.env.UI_AXE_MODULE?pathToFileURL(resolve(process.env.UI_AXE_MODULE)).href:'@axe-core/playwright');
  browser=await chromium.launch({channel: process.env.UI_BROWSER_CHANNEL || undefined,headless:true});
  const context=await browser.newContext();
  page=await context.newPage();
  await page.route('**/*',(route)=> {
    const request=route.request(),url=new URL(request.url());
    return url.origin===base&&['GET','HEAD'].includes(request.method())?route.continue():route.abort();
  });
  page.on('pageerror',(error)=>result.pageErrors.push(error.message));
  await page.goto(`${base}/admin`,{waitUntil:'domcontentloaded'});
  await page.locator('[data-layout-fixture="true"]').waitFor();
  for(const [path,label,title] of [
    ['divisi','Divisi','Divisi'],['pengurus','Anggota Pengurus','Anggota Pengurus'],
    ['riset','Riset','Riset Terkini Mahasiswa'],['dokumentasi','Dokumentasi','Foto & Dokumentasi Kegiatan GIBEI'],
  ]) {
    await page.getByRole('navigation',{name:'Menu admin',exact:true}).getByRole('link',{name:label,exact:true}).click();
    await page.waitForURL(`${base}/admin/${path}`);
    await page.getByRole('heading',{name:title,level:2,exact:true}).waitFor();
    result.checks.push(await checkAdminSpacing(page,path,workdir,AxeBuilder));
  }
  await page.getByRole('link',{name:'GIBEI UISI: ringkasan admin',exact:true}).click();
  await page.getByRole('heading',{name:'Ringkasan',exact:true}).waitFor();
  await page.locator('.admin-overview a[href="/admin/divisi"]').click();
  await page.waitForURL(`${base}/admin/divisi`);
  await page.getByRole('heading',{name:'Divisi',level:2,exact:true}).waitFor();
  result.overviewPassed=true;
  assert.equal(result.pageErrors.length,0);
  result.status='passed';
} catch(error) {
  failure=error;result.status='failed';
  if(page&&!page.isClosed())await page.screenshot({path:join(workdir,'failure-private.png'),fullPage:true});
} finally {
  if(browser)await browser.close();
  if(app.pid) {
    if(process.platform==='win32')spawnSync('taskkill',['/PID',String(app.pid),'/T','/F'],{stdio:'ignore'});
    else app.kill('SIGTERM');
  }
  closeSync(fd);
  writeFileSync(join(workdir,'result.json'),JSON.stringify(result,null,2),{mode:0o600});
  console.log(JSON.stringify({status:result.status,kind:result.kind,checks:result.checks,privateEvidenceDirectory:workdir}));
}
if(failure)throw failure;
