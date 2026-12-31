// Restore ONLY to this runner's newly generated local stack. No hosted credentials
// are loaded. A dump is trusted operator input: never use an unreviewed archive.
import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { join, resolve, relative } from 'node:path';
import { createClient } from '@supabase/supabase-js';
import { bindRestoreStackToLoopback } from './lib/local-loopback.mjs';
import { reviewedTransaction, reviewedSqlText } from './lib/reviewed-transaction.mjs';

assert.equal(process.env.ALLOW_LOCAL_HOSTED_RESTORE,'1','Explicit ALLOW_LOCAL_HOSTED_RESTORE=1 required');
assert.equal(process.argv.length,3,'Provide exactly one private backup directory');
for(const key of ['NEXT_PUBLIC_SUPABASE_URL','SUPABASE_URL']) {
  assert.ok(!process.env[key]||new URL(process.env[key]).hostname==='127.0.0.1','Inherited hosted target forbidden');
}
const root=resolve('.');
const backup=resolve(process.argv[2]);
assert.ok(relative(resolve('.tools'),backup).startsWith('hosted-backup-')&&!relative(root,backup).startsWith('..'),'Use the generated local private backup directory');
const evidence=JSON.parse(readFileSync(join(backup,'result.json'),'utf8'));
assert.equal(evidence.status,'backup-complete-restore-pending','Backup must be complete before restore');
for(const [file,expected] of Object.entries(evidence.files)) {
  assert.ok(!file.includes('/')&&!file.includes('\\'),'Unexpected backup artifact path');
  const bytes=readFileSync(join(backup,file));
  assert.equal(bytes.length,expected.bytes,'Backup artifact size mismatch');
  assert.equal(createHash('sha256').update(bytes).digest('hex'),expected.sha256,'Backup artifact checksum mismatch');
}
for(const port of [55920,55921,55922,55923,55924,55929]) {
  const server=createServer();
  await new Promise((ok,bad)=>{server.once('error',bad);server.listen(port,'127.0.0.1',ok);});
  await new Promise((ok,bad)=>server.close((error)=>error?bad(error):ok()));
}
const workdir=mkdtempSync(join(root,'.tools/restore-rehearsal-'));
// Use the same owner-only ACL policy as the original backup.
if(process.platform==='win32') {
  const who=spawnSync('whoami',[],{encoding:'utf8'});
  assert.equal(who.status,0);
  assert.equal(spawnSync('icacls',[workdir,'/inheritance:r','/grant:r',
    `${who.stdout.trim()}:(OI)(CI)F`,'*S-1-5-18:(OI)(CI)F'],{encoding:'utf8'}).status,0);
}
const env=Object.fromEntries(Object.entries(process.env).filter(([name])=>
  !/^(SUPABASE_|TURNSTILE_|SMTP_|NEXT_PUBLIC_|PG|DATABASE_URL|HOSTED_PROJECT_REF|ALLOW_HOSTED_)/i.test(name)));
env.SUPABASE_TELEMETRY_DISABLED='1';
const projectId=`restore-${randomUUID().slice(0,8)}`,network=`gibei-${projectId}`,container=`supabase_db_${projectId}`;
const cli=process.env.LOCAL_SUPABASE_CLI||resolve('.tools/supabase-cli-3.6.0/supabase.exe');
const supabase=join(workdir,'supabase');mkdirSync(supabase);
writeFileSync(join(supabase,'config.jsonc'),JSON.stringify({
  project_id:projectId,api:{enabled:true,port:55921,auto_expose_new_tables:false},
  db:{port:55922,shadow_port:55920,major_version:17,seed:{enabled:false},pooler:{enabled:false,port:55929}},
  auth:{site_url:'http://127.0.0.1:3105',enable_signup:false,enable_anonymous_sign_ins:false},
  studio:{enabled:false,port:55923},local_smtp:{enabled:false,port:55924},
  realtime:{enabled:false},storage:{enabled:true},analytics:{enabled:false},edge_runtime:{enabled:false},
},null,2));
function run(command,args,stage,{input,timeout=300000}={}) {
  const r=spawnSync(command,args,{env,cwd:workdir,input,encoding:'utf8',timeout,maxBuffer:32*1024*1024});
  writeFileSync(join(workdir,`${stage}-private.log`),`${r.stdout??''}\n${r.stderr??''}`,{mode:0o600});
  assert.equal(r.status,0,`${stage} failed; inspect owner-only private evidence`);
  return r.stdout??'';
}
const local=(args,stage)=>run(cli,[...args,'--workdir',workdir,'--network-id',network],stage,{timeout:600000});
const sql=(query,stage,database='postgres',user='postgres')=>run('docker',
  ['exec','-i',container,'psql','-X','-q','-A','-t','-U',user,'-d',database,'-v','ON_ERROR_STOP=1'],stage,{input:query});
const literal=(s)=>`'${s.replaceAll("'","''")}'`;
function find(v,name) {
  if(!v||typeof v!=='object')return;
  for(const[k,x]of Object.entries(v)){if(k.toUpperCase()===name&&typeof x==='string')return x;const nested=find(x,name);if(nested)return nested;}
}
const fingerprintSql=`
select format(
 'select json_build_object(''schema'',%L,''table'',%L,''rows'',count(*)::text,''checksum'',md5(coalesce(string_agg(digest, '''' order by digest), ''''))) from (select md5(to_jsonb(t)::text) as digest from %I.%I t) q;',
 schemaname,tablename,schemaname,tablename)
from pg_tables where schemaname not in ('pg_catalog','information_schema')
and schemaname not like 'pg_toast%' order by schemaname,tablename
\\gexec
`;
const parseRows=(text)=>text.trim().split(/\r?\n/).filter(Boolean).map((line)=>JSON.parse(line));
async function waitForPlatform(api,key,stage) {
  const end=Date.now()+60000;let ready=false,last={};
  while(Date.now()<end) {
    const states=await Promise.all(['/auth/v1/health','/storage/v1/status','/rest/v1/'].map(async(path)=>{
      try{
        const response=await fetch(`${api}${path}`,{headers:{apikey:key,Authorization:`Bearer ${key}`},signal:AbortSignal.timeout(5000)});
        const state={path,httpStatus:response.status};await response.arrayBuffer();return state;
      }catch(error){return{path,networkFailure:error.cause?.code??error.name};}
    }));
    last={services:states};ready=states.every((state)=>state.httpStatus===200);
    if(ready)break;await new Promise((ok)=>setTimeout(ok,300));
  }
  writeFileSync(join(workdir,`${stage}-private.json`),JSON.stringify(last),{mode:0o600});
  assert.ok(ready,`${stage}: local Auth/Storage/REST service unavailable`);
}
let failure;
const result={status:'incomplete',backupDirectory:backup,projectId,localOnly:true};
try {
  console.log('Restore rehearsal: NEW disposable 127.0.0.1:55921/55922. Hosted writes are impossible in this runner.');
  local(['start'],'start');
  const ports=JSON.parse(run('docker',['inspect','--format','{{json .NetworkSettings.Ports}}',container],'ports'));
  assert.ok(ports['5432/tcp']?.some((p)=>p.HostPort==='55922'),'Wrong local database port');
  const status=JSON.parse(local(['status','-o','json'],'status'));
  const api=find(status,'API_URL'),key=find(status,'SERVICE_ROLE_KEY')||find(status,'SECRET_KEY');
  assert.equal(api,'http://127.0.0.1:55921');assert.ok(key,'Local operator Storage key unavailable');
  await bindRestoreStackToLoopback({projectId,env,directory:workdir});
  await waitForPlatform(api,key,'platform-before-restore');
  console.log('PASS: disposable DB/API ports constrained to loopback before restoring private data.');
  const services=['auth','rest','storage','kong'].map((name)=>`supabase_${name}_${projectId}`);
  run('docker',['stop',...services],'services-stop');
  const roles=JSON.parse(readFileSync(join(backup,'role-inventory-private.json'),'utf8'));
  sql(`select format('create role %I nologin', r.name)
    from jsonb_to_recordset(${literal(JSON.stringify(roles.map((r)=>({name:r.name}))))}::jsonb) as r(name text)
    where not exists(select 1 from pg_roles p where p.rolname=r.name)
    \\gexec\n`,'restore-role-references','template1','supabase_admin');
  // Never drop the running postgres database: preloaded pg_net workers depend
  // on its existence. Restore into the existing disposable platform instead.
  const baseline=JSON.parse(sql(`select json_build_object(
    'schemas',(select json_agg(nspname) from pg_namespace),
    'tables',(select json_agg(schemaname||'.'||tablename) from pg_tables where schemaname not in ('pg_catalog','information_schema')),
    'extensions',(select json_agg(extname) from pg_extension));`,'local-platform-baseline','postgres','supabase_admin'));
  const toc=run('docker',['run','--rm','--mount',`type=bind,source=${backup},target=/backup,readonly`,
    '--entrypoint','pg_restore',evidence.image,'--list','/backup/database-private.dump'],'archive-list');
  const recreated=new Set(['auth','storage','realtime']);
  const eventList=[];
  const restoreList=toc.split(/\r?\n/).filter((line)=>{
    if(/^\d+;\s+\d+\s+\d+\s+EVENT TRIGGER /.test(line)) {
      assert.match(line,/ (postgres|supabase_admin)\s*$/,'Review event-trigger owners before restoring other operator identities');
      if(/ postgres\s*$/.test(line)){eventList.push(line);return false;}
    }
    const schema=line.match(/^\d+;\s+\d+\s+\d+\s+SCHEMA - (\S+) /)?.[1];
    const extension=line.match(/^\d+;\s+\d+\s+\d+\s+EXTENSION - (\S+) /)?.[1];
    if(schema&&baseline.schemas.includes(schema)&&!recreated.has(schema))return false;
    if(extension&&baseline.extensions.includes(extension))return false;
    return true;
  }).join('\n');
  writeFileSync(join(workdir,'restore-list-private.txt'),restoreList,{mode:0o600});
  writeFileSync(join(workdir,'event-list-private.txt'),`${eventList.join('\n')}\n`,{mode:0o600});
  sql('drop schema auth, storage, realtime cascade;','clear-disposable-managed-schemas','postgres','supabase_admin');
  run('docker',['cp',join(backup,'database-private.dump'),`${container}:/tmp/operator-restore.dump`],'copy-archive');
  run('docker',['cp',join(workdir,'restore-list-private.txt'),`${container}:/tmp/operator-restore-list.txt`],'copy-restore-list');
  run('docker',['exec',container,'pg_restore','-U','supabase_admin','--verbose','--exit-on-error','--clean','--if-exists',
    '--use-list=/tmp/operator-restore-list.txt','--no-tablespaces','--dbname=postgres','/tmp/operator-restore.dump'],
    'restore-database',{timeout:600000});
  if(eventList.length) {
    run('docker',['cp',join(workdir,'event-list-private.txt'),`${container}:/tmp/operator-event-list.txt`],'copy-event-list');
    // Supabase forbids a superuser-owned event trigger calling a non-superuser
    // function. Recreate these as the original postgres owner, not as superuser.
    run('docker',['exec',container,'pg_restore','-U','postgres','--exit-on-error',
      '--use-list=/tmp/operator-event-list.txt','--dbname=postgres','/tmp/operator-restore.dump'],'restore-event-triggers');
  }
  const expected=parseRows(readFileSync(join(backup,'fingerprints-before-private.jsonl'),'utf8'));
  const restored=parseRows(sql(fingerprintSql,'restored-fingerprints'));
  for(const row of expected)assert.deepEqual(restored.find((entry)=>entry.schema===row.schema&&entry.table===row.table),row,
    'Every source table must restore with matching count/content fingerprint');
  const platformExtras=restored.filter((row)=>!expected.some((entry)=>entry.schema===row.schema&&entry.table===row.table));
  for(const row of platformExtras)assert.ok(baseline.tables.includes(`${row.schema}.${row.table}`)&&
    !['public','private','payload','gibei_meta'].includes(row.schema),
    'Unexpected extra application table in restored snapshot');
  const ownership=JSON.parse(sql(`select json_agg(json_build_object('schema',n.nspname,'table',c.relname,'owner',pg_get_userbyid(c.relowner)) order by n.nspname,c.relname)
    from pg_class c join pg_namespace n on n.oid=c.relnamespace
    where (n.nspname='auth' and c.relname in ('users','schema_migrations'))
       or (n.nspname='storage' and c.relname in ('objects','migrations'));`,'restored-platform-ownership'));
  assert.equal(ownership.length,4,'All managed core tables must exist');
  for(const table of ownership)assert.equal(table.owner,table.schema==='auth'?'supabase_auth_admin':'supabase_storage_admin',
    'Managed Auth/Storage ownership must be preserved, not silently replaced');
  console.log(`PASS: logical database restore matches all ${expected.length} table counts/content fingerprints.`);
  // Reserve the gateway's preserved IP before dynamically addressed peers can
  // reuse it. Separate calls are required; multi-container starts can race.
  run('docker',['start',`supabase_kong_${projectId}`],'gateway-start');
  run('docker',['start',...services.filter((name)=>name!==`supabase_kong_${projectId}`)],'services-start');
  await waitForPlatform(api,key,'platform-after-restore');
  const client=createClient(api,key,{auth:{persistSession:false,autoRefreshToken:false},
    global:{fetch:(input,init)=>fetch(input,{...init,signal:AbortSignal.timeout(30000)})}});
  const manifest=JSON.parse(readFileSync(join(backup,'storage-manifest-private.json'),'utf8'));
  for(const object of manifest.objects) {
    assert.match(object.file,/^objects\/[0-9]{6}\.bin$/,'Invalid local object filename');
    const bytes=readFileSync(join(backup,object.file));
    assert.equal(bytes.length,object.size);assert.equal(createHash('sha256').update(bytes).digest('hex'),object.sha256);
    const uploaded=await client.storage.from(object.bucket).upload(object.path,bytes,{upsert:true,contentType:object.mime||'application/octet-stream'});
    if(uploaded.error)writeFileSync(join(workdir,'storage-restore-error-private.json'),JSON.stringify({
      name:uploaded.error.name,statusCode:uploaded.error.statusCode,message:uploaded.error.message,
    }),{mode:0o600});
    assert.ok(!uploaded.error,'Local Storage byte restore failed');
    const downloaded=await client.storage.from(object.bucket).download(object.path);
    assert.ok(!downloaded.error&&downloaded.data,'Local restored Storage download failed');
    assert.equal(createHash('sha256').update(Buffer.from(await downloaded.data.arrayBuffer())).digest('hex'),object.sha256);
  }
  console.log(`PASS: ${manifest.objects.length} Storage objects restored via local API and downloaded with matching SHA-256.`);
  // Existing schemas/data are retained. Add repository migrations only to clone.
  const {readdirSync}=await import('node:fs');
  const migrationFiles=readdirSync(join(root,'supabase/migrations')).filter((name)=>/^[0-9]{14}_.+\.sql$/.test(name)).sort();
  const historyBefore=JSON.parse(sql("select coalesce(json_agg(to_jsonb(m) order by version),'[]'::json) from supabase_migrations.schema_migrations m;",'migration-history-before'));
  for(const file of migrationFiles) {
    const source=readFileSync(join(root,'supabase/migrations',file),'utf8');
    const journal=`insert into supabase_migrations.schema_migrations(version,name,statements)
      values (${literal(file.slice(0,14))},${literal(file.slice(15,-4))},ARRAY[${reviewedSqlText(source)}]::text[]);`;
    sql(reviewedTransaction(source,journal),`migration-${file.slice(0,14)}`);
  }
  const historyAfter=JSON.parse(sql("select coalesce(json_agg(to_jsonb(m) order by version),'[]'::json) from supabase_migrations.schema_migrations m;",'migration-history-after'));
  for(const row of historyBefore)assert.deepEqual(historyAfter.find((entry)=>entry.version===row.version),row,'Legacy migration history changed');
  for(const file of migrationFiles)assert.equal(historyAfter.find((entry)=>entry.version===file.slice(0,14))?.statements?.[0],
    readFileSync(join(root,'supabase/migrations',file),'utf8'),'Journal must retain exact original SQL including CRLF');
  cpSync(join(root,'supabase/tests'),join(supabase,'tests'),{recursive:true});
  local(['test','db','--jobs','1'],'sql-tests');
  const after=parseRows(sql(fingerprintSql,'post-migration-fingerprints'));
  for(const row of expected.filter((row)=>!['auth','storage','supabase_migrations'].includes(row.schema))) {
    assert.deepEqual(after.find((item)=>item.schema===row.schema&&item.table===row.table),row,'Migration changed existing legacy application data');
  }
  console.log('PASS: all repository migrations and SQL suites pass on the restored clone; existing legacy application data preserved.');
  result.status='passed';result.tableCount=expected.length;result.objectCount=manifest.objects.length;
  result.migrations=migrationFiles;result.platformExtras=platformExtras.map(({schema,table})=>({schema,table}));
  result.atomicMigrationJournalVerified=true;
  result.ownershipNote='Original archive object ownership retained; core Auth/Storage ownership asserted. Existing local platform extensions/schemas retained to keep background workers alive; every source table verified. Missing custom-role references are created NOLOGIN locally; provider configs are not copied to local Auth.';
} catch(error) {
  failure=error;result.failure=error instanceof assert.AssertionError?error.message.split('\n')[0]:'Local restore failed; inspect owner-only evidence';
  const diagnostic=spawnSync('docker',['logs','--tail','200',container],{env,encoding:'utf8',timeout:15000,maxBuffer:4*1024*1024});
  writeFileSync(join(workdir,'database-server-diagnostic-private.log'),`${diagnostic.stdout??''}\n${diagnostic.stderr??''}`,{mode:0o600});
  for(const service of ['auth','rest','storage','kong']) {
    const log=spawnSync('docker',['logs','--tail','100',`supabase_${service}_${projectId}`],{env,encoding:'utf8',timeout:10000,maxBuffer:2*1024*1024});
    writeFileSync(join(workdir,`${service}-diagnostic-private.log`),`${log.stdout??''}\n${log.stderr??''}`,{mode:0o600});
  }
}
finally {
  try { local(['stop','--project-id',projectId,'--no-backup'],'stop'); }
  catch(error){result.cleanupFailed=true;if(failure)failure=new AggregateError([failure,error],'Rehearsal and cleanup failed');else failure=error;}
  writeFileSync(join(workdir,'result.json'),JSON.stringify(result,null,2),{mode:0o600});
  console.log(`Private restore evidence: ${workdir}`);
}
if(failure){console.error(result.failure??'Local restore or cleanup failed');process.exitCode=1;}
