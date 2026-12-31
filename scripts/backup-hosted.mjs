// Explicit operator task, not an application/CI entrypoint. Remote reads only.
// Dump/config/object bytes and private logs stay in an owner-only ignored folder.
import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { createWriteStream, mkdirSync, openSync, closeSync, readFileSync, writeFileSync, renameSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { Readable, Transform } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { createClient } from '@supabase/supabase-js';

assert.equal(process.env.ALLOW_HOSTED_BACKUP,'1','Explicit ALLOW_HOSTED_BACKUP=1 required');
assert.equal(process.argv.length,2,'No forwarded arguments');
const ref=process.env.HOSTED_PROJECT_REF;
assert.match(ref??'',/^[a-z]{20}$/,'Explicit project reference required');
process.loadEnvFile(resolve('.tools/deployment-operator.env'));
let database;
try { database=new URL(process.env.SUPABASE_BACKUP_DB_URL); } catch { throw new Error('Invalid operator DB configuration'); }
assert.ok(['postgres:','postgresql:'].includes(database.protocol)&&database.password,'Invalid operator DB configuration');
assert.ok(database.hostname===`db.${ref}.supabase.co`||
  (database.hostname.endsWith('.pooler.supabase.com')&&decodeURIComponent(database.username)===`postgres.${ref}`),'DB project mismatch');
assert.ok((!database.port||database.port==='5432')&&database.pathname==='/postgres','Use direct/session connection to postgres');
assert.ok(process.env.SUPABASE_ACCESS_TOKEN,'Operator management token required');
const image='public.ecr.aws/supabase/postgres:17.12.0.006';
const ca=process.env.SUPABASE_DB_CA_FILE;
const caMount=ca?['--mount',`type=bind,source=${resolve(ca)},target=/operator-ca.pem,readonly`]:[];
const directory=resolve('.tools',`hosted-backup-${new Date().toISOString().replaceAll(/[:.]/g,'-')}-${randomUUID().slice(0,8)}`);
mkdirSync(directory,{recursive:false,mode:0o700});
if(process.platform==='win32') {
  const who=spawnSync('whoami',[],{encoding:'utf8'});
  assert.equal(who.status,0,'Cannot identify backup owner');
  const acl=spawnSync('icacls',[directory,'/inheritance:r','/grant:r',
    `${who.stdout.trim()}:(OI)(CI)F`,'*S-1-5-18:(OI)(CI)F'],{encoding:'utf8'});
  assert.equal(acl.status,0,'Cannot restrict backup directory permissions');
}
const childEnv=Object.fromEntries(Object.entries(process.env).filter(([name])=>
  !/^(SUPABASE_|TURNSTILE_|SMTP_|NEXT_PUBLIC_|PG|DATABASE_URL)/i.test(name)));
Object.assign(childEnv,{PGHOST:database.hostname,PGPORT:database.port||'5432',
  PGUSER:decodeURIComponent(database.username),PGPASSWORD:decodeURIComponent(database.password),
  PGDATABASE:'postgres',PGSSLMODE:'verify-full',PGSSLROOTCERT:ca?'/operator-ca.pem':'system',PGCONNECT_TIMEOUT:'20'});
const pgEnv=['PGHOST','PGPORT','PGUSER','PGPASSWORD','PGDATABASE','PGSSLMODE','PGSSLROOTCERT','PGCONNECT_TIMEOUT']
  .flatMap((name)=>['--env',name]);
function pg(tool,args,stage,{file,input}={}) {
  const fd=file?openSync(join(directory,file),'wx',0o600):undefined;
  let result;
  try {
    result=spawnSync('docker',['run','--rm','--interactive',...caMount,...pgEnv,'--entrypoint',tool,image,...args],{
      env:childEnv,input,encoding:'utf8',timeout:600000,maxBuffer:32*1024*1024,
      stdio:['pipe',fd??'pipe','pipe'],
    });
  } finally { if(fd!==undefined)closeSync(fd); }
  writeFileSync(join(directory,`${stage}-private.log`),result.stderr??'',{mode:0o600});
  assert.equal(result.status,0,`${stage} failed; inspect owner-only private log, never paste credentials`);
  return result.stdout??'';
}
async function management(path) {
  const response=await fetch(`https://api.supabase.com/v1/projects/${ref}/${path}`,{
    headers:{Authorization:`Bearer ${process.env.SUPABASE_ACCESS_TOKEN}`},
    redirect:'error',signal:AbortSignal.timeout(30000),
  });
  assert.ok(response.ok,`Management read ${path.split('?')[0]} failed (${response.status})`);
  return response.json();
}
const fingerprintSql=`
\\set ON_ERROR_STOP on
select format(
 'select json_build_object(''schema'',%L,''table'',%L,''rows'',count(*)::text,''checksum'',md5(coalesce(string_agg(digest, '''' order by digest), ''''))) from (select md5(to_jsonb(t)::text) as digest from %I.%I t) q;',
 schemaname,tablename,schemaname,tablename)
from pg_tables where schemaname not in ('pg_catalog','information_schema')
and schemaname not like 'pg_toast%' order by schemaname,tablename
\\gexec
`;
function fingerprints(stage,file) {
  pg('psql',['-X','-q','-A','-t','-v','ON_ERROR_STOP=1'],stage,{file,input:fingerprintSql});
  return readFileSync(join(directory,file),'utf8').trim().split(/\r?\n/).filter(Boolean).map((line)=>JSON.parse(line));
}
const result={projectRef:ref,status:'incomplete',createdAt:new Date().toISOString(),image};
try {
  console.log('Hosted backup: explicit confirmed project; database/Storage/config reads only. Secret values are suppressed.');
  const server=pg('psql',['-X','-q','-A','-t','-c',
    "select json_build_object('version',current_setting('server_version'),'vault_secrets',(select count(*) from vault.secrets))"],'server');
  const source=JSON.parse(server.trim());
  assert.ok(source.version.startsWith('17.'),'Use matching-major PostgreSQL tools');
  assert.equal(source.vault_secrets,0,'Vault data requires a separately secured encryption-root recovery procedure');
  const before=fingerprints('fingerprints-before','fingerprints-before-private.jsonl');
  const configs={auth:await management('config/auth'),storage:await management('config/storage'),
    postgrest:await management('postgrest')};
  writeFileSync(join(directory,'provider-config-private.json'),JSON.stringify(configs,null,2),{mode:0o600});
  pg('pg_dumpall',['--roles-only','--no-role-passwords'],'roles',{file:'roles-private.sql'});
  pg('psql',['-X','-q','-A','-t','-c',
    "select coalesce(json_agg(json_build_object('name',rolname,'login',rolcanlogin)),'[]'::json) from pg_roles where rolname not like 'pg_%'"],
    'role-inventory',{file:'role-inventory-private.json'});
  pg('pg_dump',['--format=custom','--verbose'],'database',{file:'database-private.dump'});
  const keys=await management('api-keys?reveal=true');
  assert.ok(Array.isArray(keys),'Cannot read operator Storage access');
  const service=keys.find((key)=>key.name==='service_role'&&typeof key.api_key==='string')?.api_key;
  assert.ok(service,'Existing service-role key unavailable; cannot silently omit Storage bytes');
  const api=`https://${ref}.supabase.co`;
  const client=createClient(api,service,{auth:{persistSession:false,autoRefreshToken:false},
    global:{fetch:(input,init)=>fetch(input,{...init,redirect:'error',signal:AbortSignal.timeout(30000)})}});
  const buckets=await client.storage.listBuckets();
  assert.ok(!buckets.error&&Array.isArray(buckets.data),'Cannot inventory Storage buckets');
  const manifest=[];
  mkdirSync(join(directory,'objects'));
  async function walk(bucket,prefix='') {
    for(let offset=0;;offset+=100) {
      const listed=await client.storage.from(bucket).list(prefix,{limit:100,offset,sortBy:{column:'name',order:'asc'}});
      assert.ok(!listed.error&&Array.isArray(listed.data),'Storage enumeration failed');
      for(const entry of listed.data) {
        const path=prefix?`${prefix}/${entry.name}`:entry.name;
        if(!entry.id){await walk(bucket,path);continue;}
        const signed=await client.storage.from(bucket).createSignedUrl(path,120);
        assert.ok(!signed.error&&signed.data,'Cannot read Storage object');
        const url=new URL(signed.data.signedUrl);
        assert.equal(url.origin,api,'Storage source origin mismatch');
        const response=await fetch(url,{redirect:'error',signal:AbortSignal.timeout(120000)});
        assert.ok(response.ok&&response.body,'Storage object download failed');
        const file=`objects/${String(manifest.length+1).padStart(6,'0')}.bin`;
        const hash=createHash('sha256');let size=0;
        const bound=new Transform({transform(chunk,encoding,callback){
          size+=chunk.length;
          if(size>256*1024*1024)return callback(new Error('Backup object exceeds operator safety bound'));
          hash.update(chunk);callback(null,chunk);
        }});
        await pipeline(Readable.fromWeb(response.body),bound,createWriteStream(join(directory,`${file}.part`),{flags:'wx',mode:0o600}));
        if(typeof entry.metadata?.size==='number')assert.equal(size,entry.metadata.size,'Storage changed during backup');
        renameSync(join(directory,`${file}.part`),join(directory,file));
        manifest.push({bucket,path,id:entry.id,updatedAt:entry.updated_at,mime:entry.metadata?.mimetype??null,file,size,sha256:hash.digest('hex')});
      }
      if(listed.data.length<100)break;
    }
  }
  for(const bucket of buckets.data)await walk(bucket.id);
  writeFileSync(join(directory,'storage-manifest-private.json'),JSON.stringify({buckets:buckets.data,objects:manifest},null,2),{mode:0o600});
  const after=fingerprints('fingerprints-after','fingerprints-after-private.jsonl');
  assert.deepEqual(after,before,'Source changed during snapshot; coordinate a write freeze and repeat backup');
  result.status='backup-complete-restore-pending';
  result.tableCount=before.length;result.objectCount=manifest.length;result.postgresVersion=source.version;
  result.files={};
  for(const file of ['database-private.dump','roles-private.sql','role-inventory-private.json',
    'provider-config-private.json','storage-manifest-private.json','fingerprints-before-private.jsonl']) {
    const bytes=readFileSync(join(directory,file));result.files[file]={bytes:bytes.length,sha256:createHash('sha256').update(bytes).digest('hex')};
  }
  console.log(`PASS: backup files captured; ${before.length} tables and ${manifest.length} Storage objects. Restore verification is still required.`);
} catch(error) {
  result.failure=error instanceof assert.AssertionError?error.message.split('\n')[0]:'Backup failed; inspect owner-only evidence locally';
  console.error(result.failure);process.exitCode=1;
} finally {
  writeFileSync(join(directory,'result.json'),JSON.stringify(result,null,2),{mode:0o600});
  console.log(`Private backup directory: ${directory}`);
}
