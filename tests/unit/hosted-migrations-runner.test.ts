import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import { readFileSync, readdirSync } from 'node:fs';
import { reviewedTransaction, reviewedSqlText } from '../../scripts/lib/reviewed-transaction.mjs';

const runner=fileURLToPath(new URL('../../scripts/apply-reviewed-hosted.mjs',import.meta.url));
test('reviewed transaction preserves leading comments/CRLF while injecting guards and atomic journal',()=>{
  const source='-- reviewed header\r\n\r\nbegin;\r\nselect 1;\r\ncommit;\r\n-- rollback instructions\r\n';
  const wrapped=reviewedTransaction(source,'select 2;');
  assert.ok(wrapped.startsWith('-- reviewed header\r\n\r\nbegin;\nset local lock_timeout'));
  assert.match(wrapped,/lock table supabase_migrations.schema_migrations in share row exclusive mode;/);
  assert.match(wrapped,/select 2;\ncommit;\r?\n-- rollback instructions/);
  assert.equal(source.includes('select 2;'),false);
});
test('reviewed transaction rejects executable preambles or ambiguous boundaries without echoing SQL',()=>{
  for(const source of ['select 0;\nbegin;\ncommit;\n','begin;\ncommit;\ncommit;\n','select 1;\n']) {
    assert.throws(()=>reviewedTransaction(source,'select 2;'),(error:Error)=>{
      assert.doesNotMatch(error.message,/select [012];/);return true;
    });
  }
});
test('atomic journal injection preserves dollar-quoted SQL and JavaScript replacement metacharacters literally',()=>{
  const journal="select $$body$$, '$&', '$`', '$\\'', '\\.\\.';";
  assert.ok(reviewedTransaction('begin;\nselect 1;\ncommit;\n',journal).includes(`${journal}\ncommit;`));
});
test('reviewed SQL journal encoding retains exact UTF-8/CRLF without exposing content to psql scanning',()=>{
  const sql="-- Contoh — bukan konten resmi\r\nbegin;\r\nselect $$a$$, '\\.\\.';\r\ncommit;\r\n";
  const expression=reviewedSqlText(sql);
  const match=expression.match(/^convert_from\(decode\('([A-Za-z0-9+/=]+)','base64'\),'UTF8'\)$/);
  assert.ok(match);
  assert.equal(Buffer.from(match[1],'base64').toString('utf8'),sql);
});
test('every repository migration accepts guarded wrapping without editing the original SQL',()=>{
  const directory=new URL('../../supabase/migrations/',import.meta.url);
  for(const name of readdirSync(directory).filter((name)=>name.endsWith('.sql'))) {
    const original=readFileSync(new URL(name,directory),'utf8');
    assert.match(reviewedTransaction(original,'select 2;'),/set local statement_timeout='120s';/);
  }
});
test('hosted migrations require opt-in and exactly one successful restore before reading credentials',()=>{
  for(const [args,env,message] of [
    [[],{ALLOW_HOSTED_MIGRATIONS:''},/Explicit ALLOW_HOSTED_MIGRATIONS=1 required/],
    [[],{ALLOW_HOSTED_MIGRATIONS:'1'},/Exactly one successful restore/],
    [['--remote','arbitrary'],{ALLOW_HOSTED_MIGRATIONS:'1'},/Exactly one successful restore/],
  ] as const) {
    const result=spawnSync(process.execPath,[runner,...args],{env:{...process.env,...env},encoding:'utf8',timeout:10000});
    assert.notEqual(result.status,0);assert.match(result.stderr,message);assert.doesNotMatch(result.stdout,/committed/);
  }
});
