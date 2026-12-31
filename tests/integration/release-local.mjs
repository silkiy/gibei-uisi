// Full serial release rehearsal. NEW stack only; no .env loading or hosted CLI.
import assert from 'node:assert/strict';
import { randomBytes, randomUUID } from 'node:crypto';
import { spawn, spawnSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, openSync, closeSync, writeFileSync, symlinkSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chooseReleasePorts } from '../support/local-target.mjs';
import { summarizeTestFailure } from '../support/failure-summary.mjs';

assert.equal(process.env.ALLOW_LOCAL_RELEASE_TEST,'1','explicit disposable release test opt-in required');
assert.equal(process.argv.length,2,'no forwarded CLI arguments');
assert.ok(!process.env.VERCEL,'never run disposable tests on a deployment');
for(const name of ['SUPABASE_URL','NEXT_PUBLIC_SUPABASE_URL']) {
  if(process.env[name])assert.equal(new URL(process.env[name]).hostname,'127.0.0.1','refuse inherited hosted target');
}
const root=resolve(dirname(fileURLToPath(import.meta.url)),'../..');
const cli=process.env.LOCAL_SUPABASE_CLI||'supabase';
const env=Object.fromEntries(Object.entries(process.env).filter(([name])=>!/^(SUPABASE_|PG|DATABASE_URL$|NEXT_PUBLIC_SUPABASE_|NEXT_PUBLIC_TURNSTILE_|ADMIN_LOCAL_CAPTCHA_)/i.test(name)));
env.SUPABASE_TELEMETRY_DISABLED='1';
const ports=await chooseReleasePorts();
const apiOrigin=`http://127.0.0.1:${ports.api}`,appOrigin=`http://127.0.0.1:${ports.app}`;
mkdirSync(join(root,'.tools'),{recursive:true});
const workdir=mkdtempSync(join(root,'.tools/release-local-'));
const projectId=`release-${randomUUID().slice(0,8)}`,network=`gibei-${projectId}`,container=`supabase_db_${projectId}`;
const supabase=join(workdir,'supabase');
mkdirSync(supabase);
cpSync(join(root,'supabase/migrations'),join(supabase,'migrations'),{recursive:true});
cpSync(join(root,'supabase/tests'),join(supabase,'tests'),{recursive:true});
writeFileSync(join(supabase,'config.jsonc'),JSON.stringify({
  project_id:projectId,api:{enabled:true,port:ports.api,auto_expose_new_tables:false},
  db:{port:ports.db,shadow_port:ports.shadow,major_version:17,seed:{enabled:false},pooler:{enabled:false,port:ports.pooler}},
  auth:{site_url:appOrigin,additional_redirect_urls:[`${appOrigin}/admin/login`],
    enable_signup:false,enable_anonymous_sign_ins:false,enable_refresh_token_rotation:true,minimum_password_length:12},
  studio:{enabled:false,port:ports.studio},local_smtp:{enabled:true,port:ports.smtp},
  realtime:{enabled:false},storage:{enabled:true},analytics:{enabled:false},edge_runtime:{enabled:false},
},null,2));
function run(command,args,stage,{cwd=root,childEnv=env,timeout=240000}={}) {
  const result=spawnSync(command,args,{cwd,env:childEnv,encoding:'utf8',timeout,maxBuffer:32*1024*1024});
  const log=join(workdir,`${stage}-private.log`);
  writeFileSync(log,`${result.stdout??''}\n${result.stderr??''}`,{mode:0o600});
  if(result.status!==0)console.error('Child test failure:',JSON.stringify(summarizeTestFailure(stage,result.stderr)));
  assert.equal(result.status,0,`${stage} failed; inspect ignored log ${log}`);
  return result.stdout;
}
const local=(args,stage)=>run(cli,[...args,'--workdir',workdir,'--network-id',network],stage,{cwd:workdir});
function find(value,name) {
  if(!value||typeof value!=='object')return;
  for(const [key,entry]of Object.entries(value)) {
    if(key.toUpperCase()===name&&typeof entry==='string')return entry;
    const nested=find(entry,name);if(nested)return nested;
  }
}
const literal=(text)=>`'${text.replaceAll("'","''")}'`;
let app,appLog;
let failure;
console.log(`Release rehearsal target: NEW ${apiOrigin}, DB 127.0.0.1:${ports.db}, app ${appOrigin}; existing projects are not reset.`);
try {
  local(['start'],'start');
  const inspect=JSON.parse(run('docker',['inspect','--format','{{json .NetworkSettings.Ports}}',container],'inspect'));
  assert.ok(inspect['5432/tcp']?.some((binding)=>binding.HostPort===String(ports.db)));
  local(['test','db','--jobs','1'],'sql');
  const status=JSON.parse(local(['status','-o','json'],'status'));
  const apiUrl=find(status,'API_URL'),publishableKey=find(status,'PUBLISHABLE_KEY');
  assert.equal(apiUrl,apiOrigin);assert.ok(publishableKey);
  const users=['admin','nonadmin'].map((kind)=>({kind,id:randomUUID(),
    email:`release-${randomUUID()}@example.test`,password:`Local!9A${randomBytes(24).toString('hex')}`}));
  const sql=users.map((u)=>`
    insert into auth.users(id,instance_id,aud,role,email,encrypted_password,email_confirmed_at,
      raw_app_meta_data,raw_user_meta_data,created_at,updated_at,confirmation_token,recovery_token,email_change_token_new,email_change)
    values (${literal(u.id)},'00000000-0000-0000-0000-000000000000','authenticated','authenticated',${literal(u.email)},
      extensions.crypt(${literal(u.password)},extensions.gen_salt('bf')),now(),'{"provider":"email","providers":["email"]}','{}',now(),now(),'','','','');
    insert into auth.identities(id,user_id,provider_id,identity_data,provider,created_at,updated_at)
    values(gen_random_uuid(),${literal(u.id)},${literal(u.id)},jsonb_build_object('sub',${literal(u.id)},'email',${literal(u.email)},'email_verified',true),'email',now(),now());
    ${u.kind==='admin'?`insert into public.admins(user_id) values(${literal(u.id)});`:''}`).join('\n');
  const seeded=spawnSync('docker',['exec','-i',container,'psql','-U','postgres','-d','postgres','-v','ON_ERROR_STOP=1'],
    {env,input:`begin;${sql}commit;`,encoding:'utf8'});
  assert.equal(seeded.status,0,'private fixture bootstrap failed');
  const fixture=join(workdir,'accounts-private.json');
  writeFileSync(fixture,JSON.stringify({apiUrl,publishableKey,users}),{mode:0o600});
  // Windows webpack cannot resolve linked Next entrypoints across drive roots.
  const build=mkdtempSync(join(root,'.tools/gibei-release-build-'));
  for(const name of ['src','public'])cpSync(join(root,name),join(build,name),{recursive:true});
  for(const name of ['package.json','pnpm-lock.yaml','next.config.mjs','postcss.config.mjs','tsconfig.json','next-env.d.ts','.gitignore'])cpSync(join(root,name),join(build,name));
  symlinkSync(join(root,'node_modules'),join(build,'node_modules'),'junction');
  const appEnv={...env,NODE_ENV:'production',NEXT_PUBLIC_SUPABASE_URL:apiUrl,
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY:publishableKey,ADMIN_LOCAL_CAPTCHA_BYPASS:'1'};
  const next=join(root,'node_modules/next/dist/bin/next');
  run(process.execPath,[next,'build','--webpack'],'build',{cwd:build,childEnv:appEnv,timeout:600000});
  run(process.execPath,[next,'typegen'],'typegen',{cwd:build,childEnv:appEnv});
  run(process.execPath,[join(root,'node_modules/typescript/bin/tsc'),'--noEmit'],'typecheck',{cwd:build,childEnv:appEnv});
  console.log('PASS: fresh isolated production build/typecheck with explicit local environment.');
  appLog=openSync(join(workdir,'app-private.log'),'a');
  app=spawn(process.execPath,[next,'start','--hostname','127.0.0.1','--port',String(ports.app)],{
    cwd:build,env:appEnv,stdio:['ignore',appLog,appLog]});
  const deadline=Date.now()+45000;
  let healthy=false;
  while(Date.now()<deadline) {
    try{healthy=(await fetch(`${appOrigin}/api/health`,{signal:AbortSignal.timeout(5000)})).status===200;}catch{/* startup only */}
    if(healthy)break;
    if(app.exitCode!==null)throw new Error('Production app exited before readiness');
    await new Promise((ok)=>setTimeout(ok,250));
  }
  assert.ok(healthy,'production readiness never became healthy');
  const testEnv={...appEnv,LOCAL_SUPABASE_FIXTURE:fixture,LOCAL_APP_URL:appOrigin,UI_BASE_URL:appOrigin,GIBEI_RELEASE_API_URL:apiOrigin,
    UI_PLAYWRIGHT_MODULE:process.env.UI_PLAYWRIGHT_MODULE,UI_AXE_MODULE:process.env.UI_AXE_MODULE};
  const suites=['security-hardening','research-articles','divisions','editorial','divisions-browser','editorial-browser',
    'phase3-regressions','admin-ui','admin-login-ui','status-pages','asset-path-race','asset-recovery','asset-cleanup-http','direct-upload-browser'];
  for(const suite of suites) {
    run(process.execPath,[join(root,'tests/integration',`${suite}.mjs`)],suite,{childEnv:testEnv,timeout:300000});
    console.log(`PASS: ${suite}`);
  }
  run(process.execPath,[join(root,'tests/browser/beranda.mjs')],'public-ui',{childEnv:testEnv,timeout:300000});
  console.log('PASS: full public responsive/keyboard/axe regression.');
  // Home fallback returning 200 must not hide a provider outage from readiness.
  local(['stop'],'outage-stop');
  const down=await fetch(`${appOrigin}/api/health`);
  assert.equal(down.status,503);assert.deepEqual(await down.json(),{status:'unavailable'});
  local(['start'],'outage-start');
  assert.equal((await fetch(`${appOrigin}/api/health`)).status,200);
  console.log('PASS: real provider outage produces readiness 503, restart recovers to 200.');
  writeFileSync(join(workdir,'result.json'),JSON.stringify({status:'passed',suites,build,ports,publicUi:true,outage:true},null,2));
  console.log(`PASS: release-local verification complete. Evidence: ${workdir}`);
}catch(error){failure=error;}
finally {
  if(app?.pid) {
    if(process.platform==='win32')spawnSync('taskkill',['/PID',String(app.pid),'/T','/F'],{stdio:'ignore'});
    else app.kill('SIGTERM');
  }
  if(appLog!==undefined)closeSync(appLog);
  try{local(['stop','--project-id',projectId,'--no-backup'],'stop');}
  catch(error){if(failure)throw new AggregateError([failure,error],'Verification and cleanup failed');throw error;}
}
if(failure)throw failure;
