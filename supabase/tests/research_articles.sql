begin;
select plan(28);

select has_column('public', 'research', 'article_body', 'article body column exists');
select col_type_is('public', 'research', 'article_body', 'text', 'article body is text');
select col_is_null('public', 'research', 'article_body', 'legacy articles may omit body');
select ok(not exists (
  select 1 from pg_attrdef d join pg_attribute a
    on a.attrelid = d.adrelid and a.attnum = d.adnum
  where a.attrelid = 'public.research'::regclass and a.attname = 'article_body'
), 'no fabricated default body');

insert into public.research(id, category, date, title, description, author, action_label, status)
values
  ('article-sql-published', 'Test', '2026-12-17', 'Test published', 'Legacy summary', 'Test author', 'Read source', 'published'),
  ('article-sql-draft', 'Test', '2026-12-17', 'Test draft', 'Draft summary', 'Test author', 'Read source', 'draft');
select is((select article_body from public.research where id = 'article-sql-published'), null::text, 'legacy insert without body stays valid');
select lives_ok(
  $$update public.research set article_body = repeat('x', 49998) || E'\nZ' where id = 'article-sql-published'$$,
  'accept 50000 characters including paragraph breaks'
);
select is((select char_length(article_body) from public.research where id = 'article-sql-published'), 50000, 'full boundary text preserved');
select throws_ok(
  $$update public.research set article_body = repeat('x', 50001) where id = 'article-sql-published'$$,
  '23514', null, 'reject body beyond maximum'
);
select throws_ok(
  $$update public.research set article_body = '' where id = 'article-sql-published'$$,
  '23514', null, 'reject empty non-null body'
);
select throws_ok(
  $$update public.research set article_body = E' \t\n\r ' where id = 'article-sql-published'$$,
  '23514', null, 'reject whitespace-only body'
);
select lives_ok(
  $$update public.research set article_body = null where id = 'article-sql-published'$$,
  'body may be removed without unpublishing legacy record'
);
select is((select description from public.research where id = 'article-sql-published'), 'Legacy summary', 'summary remains independent from article body');
select lives_ok(
  $$update public.research set article_body = repeat('界', 50000) where id = 'article-sql-published'$$,
  'limit counts characters rather than UTF-8 bytes'
);
select is((select char_length(article_body) from public.research where id = 'article-sql-published'), 50000, 'multibyte body preserved');
update public.research set article_body = 'Published text' where id = 'article-sql-published';
update public.research set article_body = 'Private draft text' where id = 'article-sql-draft';
select ok((select relrowsecurity from pg_class where oid = 'public.research'::regclass), 'existing research RLS remains enabled');

set local role anon;
select is((select article_body from public.research where id = 'article-sql-published'), 'Published text', 'anonymous reads published body');
select is((select count(*) from public.research where id = 'article-sql-draft'), 0::bigint, 'anonymous cannot read draft body');
select throws_ok(
  $$update public.research set article_body = 'Attacker text' where id = 'article-sql-published'$$,
  '42501', null, 'anonymous cannot update article'
);
select throws_ok(
  $$insert into public.research(id,category,date,title,description,author,action_label,article_body)
    values ('article-anon','Test','2026-12-17','Test','Test','Test','Read','Attacker text')$$,
  '42501', null, 'anonymous cannot create article'
);
reset role;

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000919","role":"authenticated"}', true);
select is((select article_body from public.research where id = 'article-sql-published'), 'Published text', 'non-admin reads published body');
select is((select count(*) from public.research where id = 'article-sql-draft'), 0::bigint, 'non-admin cannot read draft body');
select lives_ok(
  $$update public.research set article_body = 'Attacker text' where id = 'article-sql-published'$$,
  'non-admin update is filtered by RLS'
);
reset role;
select is((select article_body from public.research where id = 'article-sql-published'), 'Published text', 'filtered update does not change body');

-- Temporary active membership is transactional; the real local admin is restored.
update public.admins set is_active = false where is_active;
insert into auth.users(id) values ('00000000-0000-0000-0000-000000000918');
insert into public.admins(user_id) values ('00000000-0000-0000-0000-000000000918');
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000918","role":"authenticated"}', true);
select is((select article_body from public.research where id = 'article-sql-draft'), 'Private draft text', 'active admin reads draft body');
select lives_ok(
  $$update public.research set article_body = 'Admin updated text' where id = 'article-sql-draft'$$,
  'active admin updates article body'
);
select is((select article_body from public.research where id = 'article-sql-draft'), 'Admin updated text', 'admin body update persisted inside transaction');
select lives_ok($$delete from public.research where id = 'article-sql-draft'$$, 'active admin deletes article');
select is((select count(*) from public.research where id = 'article-sql-draft'), 0::bigint, 'deleted article no longer visible');
reset role;

select * from finish();
rollback;
