// Disposable production navigation reproduction. Never reads hosted credentials.
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { captchaFixture } from './local-captcha-fixture.mjs';
import { checkAdminSpacing } from '../browser/admin-spacing.mjs';

assert.equal(process.env.ALLOW_LOCAL_CAPTCHA_TEST,'1','explicit local navigation test opt-in required');
assert.equal(process.argv.length,2,'no forwarded CLI arguments');
const fixture=await captchaFixture();
let browser,failure,page;
const evidence={pageErrors:[],failedRequests:[],responses:[],checks:[]};
try {
  const context=await fixture.start();
  await fixture.app(context);
  const {chromium}=await import(process.env.UI_PLAYWRIGHT_MODULE?pathToFileURL(resolve(process.env.UI_PLAYWRIGHT_MODULE)).href:'playwright');
  const {default:AxeBuilder}=await import(process.env.UI_AXE_MODULE?pathToFileURL(resolve(process.env.UI_AXE_MODULE)).href:'@axe-core/playwright');
  browser=await chromium.launch({channel: process.env.UI_BROWSER_CHANNEL || undefined,headless:true});
  const browserContext=await browser.newContext();
  page=await browserContext.newPage();
  page.on('pageerror',(error)=>evidence.pageErrors.push(error.message));
  page.on('requestfailed',(request)=>evidence.failedRequests.push({
    path:new URL(request.url()).pathname,error:request.failure()?.errorText,
  }));
  page.on('response',(response)=>{
    const url=new URL(response.url());
    if(url.pathname.startsWith('/admin'))evidence.responses.push({
      path:url.pathname,rsc:url.searchParams.has('_rsc'),status:response.status(),
      contentType:response.headers()['content-type'],
    });
  });
  const base='http://127.0.0.1:3104';
  await page.goto(`${base}/admin/login`,{waitUntil:'domcontentloaded'});
  await page.getByLabel('Email',{exact:true}).fill(context.user.email);
  await page.getByLabel('Password',{exact:true}).fill(context.user.password);
  await page.waitForFunction(()=>Boolean(document.querySelector('input[name="captchaToken"]')?.value));
  await page.getByRole('button',{name:'Masuk',exact:true}).click();
  await page.waitForURL(`${base}/admin`);
  await page.getByRole('heading',{name:'Ringkasan',exact:true}).waitFor();
  for(const [path,label,title] of [
    ['divisi','Divisi','Divisi'],
    ['pengurus','Anggota Pengurus','Anggota Pengurus'],
    ['riset','Riset','Riset Terkini Mahasiswa'],
    ['dokumentasi','Dokumentasi','Foto & Dokumentasi Kegiatan GIBEI'],
  ]) {
    const nav=page.getByRole('navigation',{name:'Menu admin',exact:true});
    await nav.getByRole('link',{name:label,exact:true}).click();
    await page.waitForURL(`${base}/admin/${path}`,{timeout:15000});
    await page.getByRole('heading',{name:title,exact:true,level:2}).waitFor({timeout:15000});
    assert.equal(await nav.getByRole('link',{name:label,exact:true}).getAttribute('aria-current'),'page');
    evidence.checks.push({source:'sidebar',path,result:'passed'});
    evidence.checks.push({source:'spacing',result:'passed',...await checkAdminSpacing(page,path,fixture.workdir,AxeBuilder)});
  }
  await page.getByRole('link',{name:'GIBEI UISI: ringkasan admin',exact:true}).click();
  await page.getByRole('heading',{name:'Ringkasan',exact:true}).waitFor();
  await page.locator('.admin-overview a[href="/admin/divisi"]').click();
  await page.waitForURL(`${base}/admin/divisi`,{timeout:15000});
  await page.getByRole('heading',{name:'Divisi',exact:true,level:2}).waitFor({timeout:15000});
  evidence.checks.push({source:'overview',path:'divisi',result:'passed'});
  assert.equal(evidence.pageErrors.length,0,'Navigation must not produce browser runtime errors');
  console.log('PASS: production login → all four sidebar links → overview Kelola navigation.');
} catch(error) {
  failure=error;
  if(page&&!page.isClosed()) {
    evidence.lastPath=new URL(page.url()).pathname;
    evidence.headings=await page.getByRole('heading').allTextContents();
    await page.screenshot({path:join(fixture.workdir,'navigation-failure-private.png'),fullPage:true});
  }
} finally {
  writeFileSync(join(fixture.workdir,'navigation-evidence-private.json'),JSON.stringify(evidence,null,2),{mode:0o600});
  if(browser)await browser.close();
  try{fixture.stop();}catch(error){if(failure)throw new AggregateError([failure,error],'Navigation reproduction and teardown failed');throw error;}
  console.log(`Private navigation evidence: ${fixture.workdir}`);
}
if(failure)throw failure;
