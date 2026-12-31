// Resource helper for the CAPTCHA rehearsal only. All targets are generated,
// fixed-loopback fixtures; never reads .env, linked refs or hosted credentials.
import assert from 'node:assert/strict';
import { randomBytes,randomUUID } from 'node:crypto';
import { spawn,spawnSync } from 'node:child_process';
import { cpSync,mkdirSync,mkdtempSync,readFileSync,writeFileSync,symlinkSync,openSync,closeSync } from 'node:fs';
import { createServer } from 'node:net';
import { dirname,join,resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export async function captchaFixture() {
  assert.equal(process.env.ALLOW_LOCAL_CAPTCHA_TEST,'1');
  for(const name of ['SUPABASE_URL','NEXT_PUBLIC_SUPABASE_URL']) {
    if(process.env[name])assert.equal(new URL(process.env[name]).hostname,'127.0.0.1');
  }
  for(const port of [55820,55821,55822,55823,55824,55829,3104]) {
    const server=createServer();await new Promise((ok,bad)=>{server.once('error',bad);server.listen(port,'127.0.0.1',ok);});
    await new Promise((ok,bad)=>server.close((error)=>error?bad(error):ok()));
  }
  const root=resolve(dirname(fileURLToPath(import.meta.url)),'../..');
  const env=Object.fromEntries(Object.entries(process.env).filter(([name])=>!/^(SUPABASE_|PG|DATABASE_URL$|NEXT_PUBLIC_SUPABASE_|NEXT_PUBLIC_TURNSTILE_|ADMIN_LOCAL_CAPTCHA_)/i.test(name)));
  assert.ok(!env.VERCEL);env.SUPABASE_TELEMETRY_DISABLED='1';
  mkdirSync(join(root,'.tools'),{recursive:true});
  const workdir=mkdtempSync(join(root,'.tools/captcha-local-')),projectId=`captcha-${randomUUID().slice(0,8)}`;
  const network=`gibei-${projectId}`,container=`supabase_db_${projectId}`,supabase=join(workdir,'supabase');
  mkdirSync(supabase);cpSync(join(root,'supabase/migrations'),join(supabase,'migrations'),{recursive:true});
  writeFileSync(join(supabase,'config.jsonc'),JSON.stringify({
    project_id:projectId,api:{enabled:true,port:55821,auto_expose_new_tables:false},
    db:{port:55822,shadow_port:55820,major_version:17,seed:{enabled:false},pooler:{enabled:false,port:55829}},
    auth:{site_url:'http://127.0.0.1:3104',enable_signup:false,enable_anonymous_sign_ins:false,
      // PUBLIC Cloudflare dummy secret from official docs, LOCAL TEST ONLY.
      captcha:{enabled:true,provider:'turnstile',secret:'1x0000000000000000000000000000000AA'}},
    studio:{enabled:false,port:55823},local_smtp:{enabled:true,port:55824},
    realtime:{enabled:false},storage:{enabled:true},analytics:{enabled:false},edge_runtime:{enabled:false},
  },null,2));
  const cli=process.env.LOCAL_SUPABASE_CLI||'supabase';
  function run(command,args,stage,cwd=root,childEnv=env) {
    const r=spawnSync(command,args,{cwd,env:childEnv,encoding:'utf8',timeout:600000,maxBuffer:32*1024*1024});
    const log=join(workdir,`${stage}-private.log`);
    writeFileSync(log,`${r.stdout??''}\n${r.stderr??''}`,{mode:0o600});
    assert.equal(r.status,0,`${stage} failed; inspect ignored log ${log}`);return r.stdout;
  }
  const local=(args,stage)=>run(cli,[...args,'--workdir',workdir,'--network-id',network],stage,workdir);
  const literal=(s)=>`'${s.replaceAll("'","''")}'`;
  let app,fd;
  function find(v,name) {
    if(!v||typeof v!=='object')return;
    for(const[k,x]of Object.entries(v)){if(k.toUpperCase()===name&&typeof x==='string')return x;const nested=find(x,name);if(nested)return nested;}
  }
  return {
    root,workdir,
    async start() {
      local(['start'],'start');
      const authEnv=JSON.parse(run('docker',['inspect','--format','{{json .Config.Env}}',
        `supabase_auth_${projectId}`],'auth-config'));
      assert.ok(authEnv.includes('GOTRUE_SECURITY_CAPTCHA_ENABLED=true'),'actual Auth container must enforce CAPTCHA');
      assert.ok(authEnv.includes('GOTRUE_SECURITY_CAPTCHA_PROVIDER=turnstile'),'actual Auth container must use Turnstile');
      const status=JSON.parse(local(['status','-o','json'],'status'));
      const api=find(status,'API_URL'),key=find(status,'PUBLISHABLE_KEY');
      assert.equal(api,'http://127.0.0.1:55821');assert.ok(key);
      const user={id:randomUUID(),email:`captcha-${randomUUID()}@example.test`,password:`Local!9A${randomBytes(24).toString('hex')}`};
      const sql=`begin;
        insert into auth.users(id,instance_id,aud,role,email,encrypted_password,email_confirmed_at,raw_app_meta_data,raw_user_meta_data,created_at,updated_at,confirmation_token,recovery_token,email_change_token_new,email_change)
        values(${literal(user.id)},'00000000-0000-0000-0000-000000000000','authenticated','authenticated',${literal(user.email)},extensions.crypt(${literal(user.password)},extensions.gen_salt('bf')),now(),'{"provider":"email","providers":["email"]}','{}',now(),now(),'','','','');
        insert into auth.identities(id,user_id,provider_id,identity_data,provider,created_at,updated_at)
        values(gen_random_uuid(),${literal(user.id)},${literal(user.id)},jsonb_build_object('sub',${literal(user.id)},'email',${literal(user.email)},'email_verified',true),'email',now(),now());
        insert into public.admins(user_id)values(${literal(user.id)});commit;`;
      const r=spawnSync('docker',['exec','-i',container,'psql','-U','postgres','-d','postgres','-v','ON_ERROR_STOP=1'],{env,input:sql,encoding:'utf8'});
      assert.equal(r.status,0,'CAPTCHA fixture bootstrap failed');
      return {api,key,user};
    },
    async app({api,key}) {
      // Keep linked dependencies and webpack entrypoints on the same drive.
      const build=mkdtempSync(join(root,'.tools/gibei-captcha-build-'));
      for(const name of ['src','public'])cpSync(join(root,name),join(build,name),{recursive:true});
      for(const name of ['package.json','pnpm-lock.yaml','next.config.mjs','tsconfig.json','postcss.config.mjs'])cpSync(join(root,name),join(build,name));
      symlinkSync(join(root,'node_modules'),join(build,'node_modules'),'junction');
      const appEnv={...env,NODE_ENV:'production',NEXT_PUBLIC_SUPABASE_URL:api,
        NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY:key,NEXT_PUBLIC_TURNSTILE_SITE_KEY:'1x00000000000000000000AA'};
      const next=join(root,'node_modules/next/dist/bin/next');
      run(process.execPath,[next,'build','--webpack'],'build',build,appEnv);
      fd=openSync(join(workdir,'app-private.log'),'a');
      app=spawn(process.execPath,[next,'start','--hostname','127.0.0.1','--port','3104'],{cwd:build,env:appEnv,stdio:['ignore',fd,fd]});
      const end=Date.now()+45000;let ready=false;
      while(Date.now()<end) {
        try{ready=(await fetch('http://127.0.0.1:3104/api/health',{signal:AbortSignal.timeout(5000)})).status===200;}catch{/* startup */}
        if(ready)break;
        if(app.exitCode!==null)throw new Error('CAPTCHA app exited');
        await new Promise((ok)=>setTimeout(ok,250));
      }
      assert.ok(ready,'CAPTCHA app readiness failed');
    },
    rejectCaptcha() {
      // Always-pass dummy secrets deliberately accept arbitrary nonempty tokens.
      // Exercise the actual provider failure path with its documented fail key.
      local(['stop'],'captcha-switch-stop');
      const config=JSON.parse(readFileSync(join(supabase,'config.jsonc'),'utf8'));
      config.auth.captcha.secret='2x0000000000000000000000000000000AA';
      writeFileSync(join(supabase,'config.jsonc'),JSON.stringify(config,null,2));
      local(['start'],'captcha-switch-start');
    },
    stop() {
      if(app?.pid){if(process.platform==='win32')spawnSync('taskkill',['/PID',String(app.pid),'/T','/F'],{stdio:'ignore'});else app.kill('SIGTERM');}
      if(fd!==undefined)closeSync(fd);
      local(['stop','--project-id',projectId,'--no-backup'],'stop');
    },
  };
}
