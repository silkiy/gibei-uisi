import assert from 'node:assert/strict';

// Restricted wrapper for hash-reviewed repository SQL, not a general SQL parser.
// Only blank lines and -- comments may precede the outer BEGIN.
export function reviewedTransaction(sql,journal) {
  assert.ok(/^(?:(?:[ \t]*--[^\r\n]*|[ \t]*)\r?\n)*begin;[ \t]*\r?\n/.test(sql),
    'One explicit migration transaction after comments/blank lines required');
  assert.equal([...sql.matchAll(/^begin;[ \t]*\r?$/gm)].length,1,'One outer begin is required');
  assert.equal([...sql.matchAll(/^commit;[ \t]*\r?$/gm)].length,1,'One outer commit is required');
  return sql
    .replace(/^begin;[ \t]*\r?$/m,`begin;\nset local lock_timeout='5s';\nset local statement_timeout='120s';\nlock table supabase_migrations.schema_migrations in share row exclusive mode;`)
    .replace(/^commit;[ \t]*\r?$/m,()=>`${journal}\ncommit;`);
}

// Keep the original bytes (including CRLF) out of psql's SQL/meta-command scanner.
export function reviewedSqlText(sql) {
  return `convert_from(decode('${Buffer.from(sql,'utf8').toString('base64')}','base64'),'UTF8')`;
}
