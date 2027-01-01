// Uses PUBLIC dummy keys against actual local Auth + actual Cloudflare verifier.
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { createClient } from '@supabase/supabase-js';
import { captchaFixture } from './local-captcha-fixture.mjs';

assert.equal(process.env.ALLOW_LOCAL_CAPTCHA_TEST,'1','explicit local CAPTCHA test opt-in required');
assert.equal(process.argv.length,2,'no forwarded CLI arguments');
const fixture=await captchaFixture();
let browser,failure,page;
const challengeFailures=[];
try {
  const context=await fixture.start();
  const {api,key,user}=context;
  const auth=()=>createClient(api,key,{auth:{persistSession:false,autoRefreshToken:false}});
  for(const captchaToken of [undefined]) {
    const result=await auth().auth.signInWithPassword({email:user.email,password:user.password,options:{captchaToken}});
    assert.ok(result.error,`direct Auth ${captchaToken===undefined?'missing':'invalid'} challenge must fail`);
    assert.match(result.error.code??'',/captcha/i);
  }
  const accepted=auth();
  assert.ok(!(await accepted.auth.signInWithPassword({email:user.email,password:user.password,
    options:{captchaToken:'XXXX.DUMMY.TOKEN.XXXX'}})).error,'official dummy verifier should accept dummy token');
  await accepted.auth.signOut();
  console.log('PASS: actual Auth provider denies missing CAPTCHA; always-pass dummy secret accepts test token (not proof of production token validation).');
  await fixture.app(context);
  const {chromium}=await import(process.env.UI_PLAYWRIGHT_MODULE?pathToFileURL(resolve(process.env.UI_PLAYWRIGHT_MODULE)).href:'playwright');
  const {default:AxeBuilder}=await import(process.env.UI_AXE_MODULE?pathToFileURL(resolve(process.env.UI_AXE_MODULE)).href:'@axe-core/playwright');
  browser=await chromium.launch({channel: process.env.UI_BROWSER_CHANNEL || undefined,headless:true});
  const browserContext=await browser.newContext();
  page=await browserContext.newPage();
  page.on('requestfailed',(request)=>{
    if(new URL(request.url()).hostname==='challenges.cloudflare.com') {
      challengeFailures.push(request.failure()?.errorText??'challenge request failed');
    }
  });
  const errors=[];page.on('pageerror',(error)=>errors.push(error.message));
  // Turnstile can keep background requests alive; its callback/token is the
  // readiness signal, not global network idleness.
  const deniedResponse=await page.goto('http://127.0.0.1:3104/admin',{waitUntil:'domcontentloaded'});
  assert.ok(!deniedResponse.headers()['content-security-policy'].includes('https://challenges.cloudflare.com'),
    'Protected pages must not gain the login-only CAPTCHA policy');
  const loginDocument=page.waitForResponse((response)=>response.request().resourceType()==='document'&&
    new URL(response.url()).pathname==='/admin/login',{timeout:15000});
  await page.getByRole('link',{name:'Masuk ke admin',exact:true}).click();
  const loginResponse=await loginDocument;
  assert.ok(loginResponse.headers()['content-security-policy'].includes('https://challenges.cloudflare.com'),
    'Recovery navigation must apply the new login document CAPTCHA policy');
  assert.notEqual(loginResponse.headers()['content-security-policy'],deniedResponse.headers()['content-security-policy'],
    'Login must not reuse the denied page document policy');
  await page.getByRole('heading',{name:'Masuk ke admin',exact:true}).waitFor();
  await page.getByRole('group',{name:'Verifikasi keamanan Turnstile',exact:true}).waitFor();
  for(const width of [320,640,1440]) {
    await page.setViewportSize({width,height:900});
    await page.waitForFunction(()=>{
      const group=document.querySelector('[aria-label="Verifikasi keamanan Turnstile"]');
      return group?.dataset.size===(group.clientWidth>=300?'flexible':'compact');
    });
    await page.waitForFunction(()=>Boolean(document.querySelector('input[name="captchaToken"]')?.value),undefined,{timeout:45000});
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true,'widget must fit viewport');
    const violations=(await new AxeBuilder({page}).analyze()).violations;
    assert.equal(violations.length,0,`CAPTCHA login accessibility at ${width}: ${JSON.stringify(
      violations.map(({id,impact,nodes})=>({id,impact,nodes:nodes.slice(0,5).map(({target,failureSummary})=>({target,failureSummary}))})),
    )}`);
  }
  await page.getByLabel('Email',{exact:true}).fill(user.email);
  await page.getByLabel('Password',{exact:true}).fill(user.password);
  await page.locator('input[name="captchaToken"]').evaluate((el)=>{el.value='';});
  await page.getByRole('button',{name:'Masuk',exact:true}).click();
  await page.getByRole('alert').filter({hasText:'Data login tidak valid'}).waitFor();
  await page.waitForFunction(()=>Boolean(document.querySelector('input[name="captchaToken"]')?.value),undefined,{timeout:45000});
  await page.getByLabel('Password',{exact:true}).fill(user.password);
  await page.getByRole('button',{name:'Masuk',exact:true}).click();
  await page.waitForURL('**/admin');
  assert.equal(errors.length,0,'no hydration/widget runtime errors');
  const cookies=await page.context().cookies();
  assert.ok(cookies.filter((c)=>c.name.startsWith('sb-')).every((c)=>c.httpOnly&&c.secure),'CAPTCHA does not weaken session cookies');
  console.log('PASS: real nonce/CSP Turnstile render, 320/640/1440px + axe, missing-token action denial, challenge reset and successful HttpOnly login.');
  // Deterministic provider-boundary simulation supplements (never replaces)
  // the actual Cloudflare/actual Auth checks above and below.
  const callbackPage=await browserContext.newPage();
  await callbackPage.route('https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit',async(route)=>{
    await route.fulfill({status:200,contentType:'application/javascript',body:`
      window.turnstile={
        render(host,options){
          window.__captchaCallbacks=options;
          window.__captchaHost=host;
          const button=document.createElement('button');
          button.type='button';button.textContent='Selesaikan verifikasi uji';
          button.onclick=()=>options.callback('XXXX.DUMMY.TOKEN.XXXX');
          host.replaceChildren(button);return 'local-callback-fixture';
        },
        reset(){window.__captchaResetCount=(window.__captchaResetCount||0)+1;},
        remove(){window.__captchaHost?.replaceChildren();}
      };
    `});
  });
  await callbackPage.goto('http://127.0.0.1:3104/admin/login',{waitUntil:'domcontentloaded'});
  const challenge=callbackPage.getByRole('button',{name:'Selesaikan verifikasi uji',exact:true});
  await challenge.waitFor();
  let previousSize;
  for(const [width,size] of [[320,'compact'],[640,'flexible'],[1440,'flexible']]) {
    await callbackPage.setViewportSize({width,height:900});
    await callbackPage.waitForFunction((expected)=>window.__captchaCallbacks?.size===expected,size,{timeout:10000});
    const group=callbackPage.getByRole('group',{name:'Verifikasi keamanan Turnstile',exact:true});
    assert.equal(await group.evaluate((el)=>getComputedStyle(el).justifyItems),'center','narrow widgets must be centered, not scaled/cropped');
    const token=await callbackPage.locator('input[name="captchaToken"]').inputValue();
    if(previousSize===size)assert.notEqual(token,'','unchanged sizing must not unnecessarily reset a solved widget');
    else {
      await callbackPage.waitForFunction(()=>document.querySelector('input[name="captchaToken"]')?.value==='');
      assert.equal(await callbackPage.locator('input[name="captchaToken"]').inputValue(),'','a newly sized widget cannot reuse a prior token');
    }
    await challenge.click();
    await callbackPage.waitForFunction(()=>Boolean(document.querySelector('input[name="captchaToken"]')?.value));
    previousSize=size;
  }
  // Return to an unsolved challenge before testing keyboard completion.
  await callbackPage.evaluate(()=>window.__captchaCallbacks['expired-callback']());
  await callbackPage.getByRole('status').filter({hasText:'Verifikasi kedaluwarsa. Selesaikan kembali verifikasi.'}).waitFor();
  assert.equal(await callbackPage.locator('input[name="captchaToken"]').inputValue(),'','expiry clears the committed token');
  const submit=callbackPage.getByRole('button',{name:'Masuk',exact:true});
  assert.equal(await submit.isDisabled(),true,'no token must disable submission');
  await callbackPage.getByLabel('Email',{exact:true}).fill(user.email);
  const password=callbackPage.getByLabel('Password',{exact:true});
  await password.fill(user.password);
  await password.press('Tab');
  assert.equal(await callbackPage.getByRole('button',{name:'Tampilkan password',exact:true}).evaluate((el)=>el===document.activeElement),true);
  await callbackPage.keyboard.press('Tab');
  assert.equal(await challenge.evaluate((el)=>el===document.activeElement),true,'widget boundary must be keyboard reachable');
  await callbackPage.keyboard.press('Enter');
  await callbackPage.waitForFunction(()=>Boolean(document.querySelector('input[name="captchaToken"]')?.value));
  assert.equal(await submit.isEnabled(),true);
  for(const [callback,message] of [
    ['expired-callback','Verifikasi kedaluwarsa. Selesaikan kembali verifikasi.'],
    ['error-callback','Verifikasi gagal dimuat. Muat ulang halaman untuk mencoba lagi.'],
    ['timeout-callback','Verifikasi kehabisan waktu. Coba kembali.'],
  ]) {
    await callbackPage.evaluate((name)=>window.__captchaCallbacks[name](),callback);
    await callbackPage.getByRole('status').filter({hasText:message}).waitFor();
    assert.equal(await callbackPage.locator('input[name="captchaToken"]').inputValue(),'');
    assert.equal(await submit.isDisabled(),true,'provider failure/expiry must clear stale token');
    await challenge.focus();await callbackPage.keyboard.press('Enter');
    await callbackPage.waitForFunction(()=>Boolean(document.querySelector('input[name="captchaToken"]')?.value));
    assert.equal(await submit.isEnabled(),true,'new completion must recover submission');
  }
  await callbackPage.keyboard.press('Tab');
  assert.equal(await submit.evaluate((el)=>el===document.activeElement),true,'widget boundary must not trap focus');
  await callbackPage.close();
  console.log('PASS: simulated provider expiry/error/timeout clear token and disable submit; fresh completion recovers; keyboard crosses widget boundary without a trap (not a test of Cloudflare iframe internals).');
  await browser.close();browser=undefined;
  fixture.rejectCaptcha();
  for(const captchaToken of ['invalid-fixture-token','XXXX.DUMMY.TOKEN.XXXX']) {
    const denied=await auth().auth.signInWithPassword({email:user.email,password:user.password,options:{captchaToken}});
    assert.ok(denied.error,'always-fail provider must reject tokens through direct Auth');
    assert.match(denied.error.code??'',/captcha/i);
  }
  console.log('PASS: actual Auth + always-fail verifier rejects invalid and dummy tokens; production-key rejection remains a hosted gate.');
}catch(error){
  if(page&&!page.isClosed()) {
    console.error('CAPTCHA diagnostics:',JSON.stringify({
      challengeFailures,
      status:await page.getByRole('status').allTextContents().catch(()=>[]),
      challengeFrames:page.frames().filter((frame)=>frame.url().startsWith('https://challenges.cloudflare.com/')).length,
    }));
  }
  failure=error;
}
finally {
  if(browser)await browser.close();
  try{fixture.stop();}catch(error){if(failure)throw new AggregateError([failure,error],'CAPTCHA verification and teardown failed');throw error;}
}
if(failure)throw failure;
