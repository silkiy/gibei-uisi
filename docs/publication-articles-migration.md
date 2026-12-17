# Research article body: migration and A1 evidence

## Status

The user approved the article spec/plan and asked implementation to begin.
**A1 is complete locally.** Subsequent admin/detail/homepage work is documented in
`docs/publication-articles-verification.md`; the A1-specific evidence below is
historical for that increment. Phase 4 has not begun.

Migration: `supabase/migrations/20261217040000_research_article_body.sql`.
SQL tests: `supabase/tests/research_articles.sql`.

## Change

Adds nullable `public.research.article_body` as PostgreSQL `text`:

- NULL is valid; there is no fabricated default or backfill.
- A non-null body must contain non-whitespace text.
- `char_length(article_body)` must not exceed 50,000 characters.
- Summary, title, dates, status, order, timestamps, ownership, file and cover
  references remain unchanged. No existing table/policy/function is replaced.
- Existing row-level policies govern the column: published rows can be read
  publicly, draft rows only by an active admin; mutations remain admin-only.

The column is plain text, not HTML. Future A2/A4 code must validate input and
render escaped React text. The database does not sanitize markup or implement
the article rendering/UI. The homepage continues using its existing explicit
field projection until subsequent tasks.

## Local apply

CLI 3.6.0 `migration up --help` was checked: it targets the local stack by default;
there is no `--local` flag for this command version. No remote flag/login/link was
used. Docker Desktop was started because its daemon had been stopped.

The current migrations and new SQL test were copied into the existing isolated
workspace, then only the pending migration was applied:

```powershell
$env:SUPABASE_ACCESS_TOKEN = $null
$env:SUPABASE_TELEMETRY_DISABLED = '1'
& '.tools/supabase-cli-3.6.0/supabase.exe' migration up --workdir '.tools/supabase-phase2-local' --network-id gibei-phase2-local
& '.tools/supabase-cli-3.6.0/supabase.exe' test db --workdir '.tools/supabase-phase2-local' --network-id gibei-phase2-local
```

Target output confirmed `127.0.0.1:55422` and only migration
`20261217040000_research_article_body.sql` was applied. No reset was run.

## Actual verification

1. **RED:** before adding the migration, the existing 103 assertions passed,
   while the new test failed because `article_body` did not exist.
2. **GREEN:** after applying the migration, **131/131 assertions across four
   SQL files passed** (103 existing + 28 new).
3. New coverage: nullable/default-free legacy insertion; 50,000-character
   boundaries and multibyte text; empty/whitespace rejection; summary independence;
   anonymous/non-admin published reads and draft denial; denied anonymous writes;
   non-admin no-op updates; active-admin draft read/update/delete.
4. A separate disposable database inside the local PostgreSQL instance rehearsed
   apply → populate body → drop column → reapply. It used the original research
   table shape with stub FK targets, **not a full cloned Supabase installation**.
   The actual migration file was executed twice; assertions proved all legacy
   fields stayed identical and the body constraint was restored. The rehearsal
   database was then dropped. The live reviewer database was never rolled back.
5. Hashes taken before/after exclude only the newly added research column:
   existing research field values (including timestamps), admin memberships and
   Auth users matched exactly. The asset count also matched.
6. Application source was not changed in A1. Existing **114 unit tests**, lint
   and diff whitespace check passed. Build/typecheck/browser were not rerun in
   this SQL-only increment; the previous main verification is historical.

Both hash snapshot and rehearsal harness are ignored under
`.tools/supabase-phase2-local/`; no private fixtures/credentials are committed.

## Rollback and deployment boundary

For a future separately approved deployment: migrate the approved database before
shipping application code that selects the new column. No hosted database has
been modified or verified by this work.

Rollback is **data-destructive for new article bodies**. First export/back up
article IDs and body content through an approved secure database backup process;
never paste that export into a chat, repository or public artifact. Roll back any
application code that requires the column before dropping it. Only after explicit
approval, the schema inverse is:

```sql
begin;
alter table public.research drop column article_body;
commit;
```

Do not run this on the reviewer or hosted database as a routine test. Reapplying
the migration restores the column/constraint with NULL bodies, **not the deleted
text**. A real rollback also needs a deliberate migration-history reconciliation;
do not delete history rows ad hoc or add a destructive down-migration to the
forward migrations directory.
