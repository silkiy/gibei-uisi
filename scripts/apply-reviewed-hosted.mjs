// Operator-only: apply exactly the SQL versions proven on a restored snapshot.
// No reset/down migration, Auth PATCH, file-byte mutation or deployment.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve, join, relative } from 'node:path';
import { reviewedTransaction, reviewedSqlText } from './lib/reviewed-transaction.mjs';

assert.equal(process.env.ALLOW_HOSTED_MIGRATIONS,'1','Explicit ALLOW_HOSTED_MIGRATIONS=1 required');
assert.equal(process.argv.length,3,'Exactly one successful restore evidence directory required');
const ref=process.env.HOSTED_PROJECT_REF;
assert.match(ref??'',/^[a-z]{20}$/,'Explicit confirmed project required');
const rehearsal=resolve(process.argv[2]);
assert.ok(relative(resolve('.tools'),rehearsal).startsWith('restore-rehearsal-')&&
  !relative(resolve('.tools'),rehearsal).startsWith('..'),'Use the generated successful restore evidence');
const proof=JSON.parse(readFileSync(join(rehearsal,'result.json'),'utf8'));
assert.equal(proof.status,'passed','Restore rehearsal must have passed');
assert.equal(proof.atomicMigrationJournalVerified,true,'Exact atomic migration journal must pass locally first');
assert.equal(proof.cleanupFailed,undefined,'Disposable restore must be cleaned');
const backup=JSON.parse(readFileSync(join(proof.backupDirectory,'result.json'),'utf8'));
assert.equal(backup.status,'backup-complete-restore-pending');
assert.equal(backup.projectRef,ref,'Backup project mismatch');
const reviewed=JSON.parse(readFileSync(join(rehearsal,'reviewed-migrations-private.json'),'utf8'));
assert.deepEqual(reviewed.map((entry)=>entry.file),proof.migrations,'Reviewed migration list mismatch');
const migrations=reviewed.map((entry)=>{
  assert.match(entry.file,/^[0-9]{14}_[a-z0-9_]+\.sql$/);
  const sql=readFileSync(resolve('supabase/migrations',entry.file),'utf8');
  assert.equal(createHash('sha256').update(sql).digest('hex'),entry.sha256,'SQL changed since reviewed rehearsal');
  reviewedTransaction(sql,''); // Validate before reading credentials or connecting.
  return {...entry,sql,version:entry.file.slice(0,14),name:entry.file.slice(15,-4)};
});
process.loadEnvFile(resolve('.tools/deployment-operator.env'));
let url;
try{url=new URL(process.env.SUPABASE_BACKUP_DB_URL);}catch{throw new Error('Invalid operator database configuration');}
assert.ok(['postgres:','postgresql:'].includes(url.protocol)&&url.password&&url.pathname==='/postgres');
assert.ok(url.hostname===`db.${ref}.supabase.co`||
  (url.hostname.endsWith('.pooler.supabase.com')&&decodeURIComponent(url.username)===`postgres.${ref}`),'Database project mismatch');
assert.ok(!url.port||url.port==='5432','Use direct/session port');
assert.ok(process.env.SUPABASE_DB_CA_FILE,'Verified Supabase CA file required');
const directory=join(rehearsal,`hosted-apply-${new Date().toISOString().replaceAll(/[:.]/g,'-')}`);
mkdirSync(directory,{mode:0o700});
const env=Object.fromEntries(Object.entries(process.env).filter(([name])=>
  !/^(SUPABASE_|TURNSTILE_|SMTP_|NEXT_PUBLIC_|PG|DATABASE_URL)/i.test(name)));
Object.assign(env,{PGHOST:url.hostname,PGPORT:url.port||'5432',PGUSER:decodeURIComponent(url.username),
  PGPASSWORD:decodeURIComponent(url.password),PGDATABASE:'postgres',PGSSLMODE:'verify-full',
  PGSSLROOTCERT:'/operator-ca.pem',PGCONNECT_TIMEOUT:'20'});
const pgEnv=['PGHOST','PGPORT','PGUSER','PGPASSWORD','PGDATABASE','PGSSLMODE','PGSSLROOTCERT','PGCONNECT_TIMEOUT']
  .flatMap((name)=>['--env',name]);
function sql(query,stage) {
  const r=spawnSync('docker',['run','--rm','--interactive','--mount',
    `type=bind,source=${resolve(process.env.SUPABASE_DB_CA_FILE)},target=/operator-ca.pem,readonly`,
    ...pgEnv,'--entrypoint','psql',backup.image,'-X','-q','-A','-t','-v','ON_ERROR_STOP=1'],{
    env,input:query,encoding:'utf8',timeout:240000,maxBuffer:32*1024*1024});
  writeFileSync(join(directory,`${stage}-private.log`),`${r.stdout??''}\n${r.stderr??''}`,{mode:0o600});
  assert.equal(r.status,0,`${stage} failed; inspect owner-only private evidence`);
  return r.stdout.trim();
}
const literal=(s)=>`'${s.replaceAll("'","''")}'`;
const fingerprintSql=`
select format(
 'select json_build_object(''schema'',%L,''table'',%L,''rows'',count(*)::text,''checksum'',md5(coalesce(string_agg(digest, '''' order by digest), ''''))) from (select md5(to_jsonb(t)::text) as digest from %I.%I t %s) q;',
 schemaname,tablename,schemaname,tablename,
 case when schemaname='storage' and tablename='buckets' then 'where id not in (''admin-assets'',''admin-quarantine'')' else '' end)
from pg_tables where schemaname not in ('pg_catalog','information_schema') and schemaname not like 'pg_toast%'
order by schemaname,tablename
\\gexec
`;
const parseRows=(text)=>text.split(/\r?\n/).filter(Boolean).map((line)=>JSON.parse(line));
const result={status:'incomplete',projectRef:ref,restoreEvidence:rehearsal,applied:[],alreadyApplied:[]};
try {
  const history=JSON.parse(sql("select coalesce(json_agg(to_jsonb(m) order by version),'[]'::json) from supabase_migrations.schema_migrations m;",'history-before'));
  const original=history.filter((row)=>!migrations.some((migration)=>migration.version===row.version));
  for(const migration of migrations) {
    const previous=history.find((row)=>row.version===migration.version);
    if(previous)assert.ok(previous.name===migration.name&&previous.statements?.length===1&&previous.statements[0]===migration.sql,
      'Existing migration journal must match exact reviewed SQL');
  }
  const expected=parseRows(readFileSync(join(proof.backupDirectory,'fingerprints-before-private.jsonl'),'utf8').trim());
  function assertPreserved(current) {
    for(const row of expected.filter((row)=>row.schema!=='supabase_migrations')) {
      assert.deepEqual(current.find((entry)=>entry.schema===row.schema&&entry.table===row.table),row,
        'Existing snapshot data changed; stop and investigate before advancing');
    }
  }
  assertPreserved(parseRows(sql(fingerprintSql,'data-before')));
  console.log('PASS: target, successful restore, reviewed SQL hashes and existing source data verified.');
  for(const migration of migrations) {
    if(history.some((row)=>row.version===migration.version)){result.alreadyApplied.push(migration.version);continue;}
    const journal=`insert into supabase_migrations.schema_migrations(version,name,statements)
      values (${literal(migration.version)},${literal(migration.name)},ARRAY[${reviewedSqlText(migration.sql)}]::text[]);`;
    const query=reviewedTransaction(migration.sql,journal);
    sql(`set standard_conforming_strings=on;\n${query}`,`apply-${migration.version}`);
    result.applied.push(migration.version);
    console.log(`PASS: migration ${migration.version} committed with its original version journal.`);
  }
  const after=JSON.parse(sql("select coalesce(json_agg(to_jsonb(m) order by version),'[]'::json) from supabase_migrations.schema_migrations m;",'history-after'));
  for(const row of original)assert.deepEqual(after.find((entry)=>entry.version===row.version),row,'Legacy migration history changed');
  for(const migration of migrations)assert.equal(after.find((row)=>row.version===migration.version)?.statements?.[0],migration.sql,'Applied SQL journal mismatch');
  assertPreserved(parseRows(sql(fingerprintSql,'data-after')));
  sql("notify pgrst, 'reload schema';",'schema-cache');
  result.status='passed';result.legacyHistoryCount=original.length;result.totalHistoryCount=after.length;
  console.log('PASS: reviewed migrations applied; legacy history, existing application data and original Storage bytes metadata preserved.');
} catch(error) {
  result.failure=error instanceof assert.AssertionError?error.message.split('\n')[0]:'Hosted migration operation failed; inspect private evidence';
  console.error(result.failure);process.exitCode=1;
} finally {
  writeFileSync(join(directory,'result.json'),JSON.stringify(result,null,2),{mode:0o600});
  console.log(`Private migration evidence: ${directory}`);
}
