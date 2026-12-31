// Operator-only, read-only UI diagnosis. A HUMAN must complete the real CAPTCHA.
// Never generates a login token, disables verification, or changes content.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { parseEnv } from 'node:util';
import { pathToFileURL } from 'node:url';

assert.equal(process.env.ALLOW_PREVIEW_NAVIGATION_DIAGNOSIS,'1','Explicit Preview navigation diagnosis opt-in required');
assert.equal(process.argv.length,2,'No forwarded arguments');
const root=resolve('.tools/hosted-backup-2026-12-22T02-31-18-268Z-75d438a4');
const deployed=JSON.parse(readFileSync(join(root,'preview-final-deployment-result.json'),'utf8'));
const base=deployed.url;
assert.equal(base,'https://gibei-uisi-5860m22ai-silkiys-projects.vercel.app','Only the approved Preview may be diagnosed');
assert.equal(deployed.target,'preview');
const operator=parseEnv(readFileSync('.tools/deployment-operator.env','utf8'));
assert.ok(operator.ADMIN_NEW_EMAIL&&operator.ADMIN_NEW_PASSWORD,'Private operator login inputs required');
const directory=join(root,`navigation-diagnosis-${new Date().toISOString().replaceAll(/[:.]/g,'-')}`);
mkdirSync(directory,{mode:0o700});
const cli=join(process.env.LOCALAPPDATA,'npm-cache/_npx/67eb4586ca667318/node_modules/vercel/dist/index.js');
const jar=join(directory,'vercel-cookie-private.txt');
const accessed=spawnSync(process.execPath,[cli,'curl','/admin/login?x-vercel-set-bypass-cookie=true',
  '--deployment',base,'--','--silent','--show-error','--max-time','35','--cookie-jar',jar],{
  cwd:deployed.sourceDirectory,encoding:'utf8',timeout:60000,maxBuffer:4*1024*1024,
});
writeFileSync(join(directory,'vercel-access-private.log'),`${accessed.stdout??''}\n${accessed.stderr??''}`,{mode:0o600});
assert.equal(accessed.status,0,'Authorized Preview access failed; private diagnostic retained');
const cookies=readFileSync(jar,'utf8').split(/\r?\n/).filter((line)=>
  (!line.startsWith('#')||line.startsWith('#HttpOnly_'))&&line.split('\t').length===7).map((line)=>{
  const [domain,,path,secure,expires,name,value]=line.replace(/^#HttpOnly_/,'').split('\t');
  return {domain,path,secure:secure==='TRUE',expires:Number(expires)||-1,name,value,httpOnly:line.startsWith('#HttpOnly_')};
});
assert.ok(cookies.length,'Authorized Preview session unavailable');
const {chromium}=await import(pathToFileURL(join(process.env.LOCALAPPDATA,
  'npm-cache/_npx/e41f203b7505f1fb/node_modules/playwright/index.mjs')).href);
const browser=await chromium.launch({channel:'chrome',headless:false});
const evidence={target:'preview',pageErrors:[],consoleErrors:[],requestsFailed:[],responses:[],checks:[]};
let page,failure;
try {
  const context=await browser.newContext({viewport:{width:1440,height:1000}});
  await context.addCookies(cookies);
  page=await context.newPage();
  page.on('pageerror',(error)=>evidence.pageErrors.push(error.message));
  page.on('console',(message)=>{if(message.type()==='error')evidence.consoleErrors.push(message.text());});
  page.on('requestfailed',(request)=>evidence.requestsFailed.push({
    path:new URL(request.url()).pathname,error:request.failure()?.errorText,
  }));
  page.on('response',(response)=>{
    const url=new URL(response.url());
    if(url.pathname.startsWith('/admin'))evidence.responses.push({
      path:url.pathname,rsc:url.searchParams.has('_rsc'),status:response.status(),
      contentType:response.headers()['content-type'],
    });
  });
  await page.goto(`${base}/admin/login`,{waitUntil:'domcontentloaded'});
  await page.getByRole('heading',{name:'Masuk ke admin',exact:true}).waitFor();
  await page.getByLabel('Email',{exact:true}).fill(operator.ADMIN_NEW_EMAIL);
  await page.getByLabel('Password',{exact:true}).fill(operator.ADMIN_NEW_PASSWORD);
  console.log('Chrome uji siap. Selesaikan Verify you are human secara manual; jangan salin token atau password ke chat.');
  await page.waitForFunction(()=>Boolean(document.querySelector('input[name="captchaToken"]')?.value),undefined,{timeout:300000});
  await page.getByRole('button',{name:'Masuk',exact:true}).click();
  await page.waitForURL(`${base}/admin`,{timeout:45000});
  await page.getByRole('heading',{name:'Ringkasan',exact:true}).waitFor();
  evidence.loginPassed=true;
  for(const [path,label,title] of [
    ['divisi','Divisi','Divisi'],['pengurus','Anggota Pengurus','Anggota Pengurus'],
    ['riset','Riset','Riset Terkini Mahasiswa'],['dokumentasi','Dokumentasi','Foto & Dokumentasi Kegiatan GIBEI'],
  ]) {
    const check={path,sidebarPassed:false,directPassed:false};
    await page.getByRole('navigation',{name:'Menu admin',exact:true}).getByRole('link',{name:label,exact:true}).click();
    try {
      await page.waitForURL(`${base}/admin/${path}`,{timeout:15000});
      await page.getByRole('heading',{name:title,level:2,exact:true}).waitFor({timeout:15000});
      check.sidebarPassed=true;
    } catch {
      check.afterClickPath=new URL(page.url()).pathname;
      await page.screenshot({path:join(directory,`${path}-after-click-private.png`),fullPage:true});
    }
    await page.goto(`${base}/admin/${path}`,{waitUntil:'domcontentloaded'});
    try {
      await page.getByRole('heading',{name:title,level:2,exact:true}).waitFor({timeout:15000});
      check.directPassed=true;
    } catch {check.directHeadings=await page.getByRole('heading').allTextContents();}
    evidence.checks.push(check);
    if(!check.directPassed)break;
  }
  await page.goto(`${base}/admin`,{waitUntil:'domcontentloaded'});
  await page.getByRole('heading',{name:'Ringkasan',exact:true}).waitFor();
  await page.locator('.admin-overview a[href="/admin/divisi"]').click();
  try {
    await page.waitForURL(`${base}/admin/divisi`,{timeout:15000});
    await page.getByRole('heading',{name:'Divisi',level:2,exact:true}).waitFor({timeout:15000});
    evidence.overviewPassed=true;
  } catch {evidence.overviewPassed=false;}
} catch(error) {
  failure=error;
  evidence.failure='Diagnosis incomplete; inspect private evidence (no credential values printed).';
  if(page&&!page.isClosed()) {
    evidence.lastPath=new URL(page.url()).pathname;
    await page.screenshot({path:join(directory,'incomplete-private.png'),fullPage:true,
      mask:[page.locator('#admin-email'),page.locator('#admin-password')]});
  }
} finally {
  writeFileSync(join(directory,'result-private.json'),JSON.stringify(evidence,null,2),{mode:0o600});
  await browser.close();
  console.log(JSON.stringify({loginPassed:evidence.loginPassed??false,checks:evidence.checks,
    overviewPassed:evidence.overviewPassed??false,pageErrorCount:evidence.pageErrors.length,
    consoleErrorCount:evidence.consoleErrors.length,privateEvidenceDirectory:directory}));
}
if(failure)process.exitCode=1;
