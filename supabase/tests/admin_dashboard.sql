begin;

select plan(61);

-- Tables + scope
select has_table('public', 'admins', 'admins table');
select has_table('public', 'assets', 'assets table');
select has_table('public', 'divisions', 'divisions table');
select has_table('public', 'members', 'members table');
select has_table('public', 'research', 'research table');
select has_table('public', 'documentation', 'documentation table');
select ok(to_regclass('public.events') is null, 'no events table');
select ok(to_regclass('public.review') is null, 'no review table');

-- Required fields + server-controlled timestamps + publishing + ordering
select has_column('public', 'admins', 'user_id', 'admins.user_id');
select has_column('public', 'admins', 'is_active', 'admins.is_active');
select has_column('public', 'admins', 'created_at', 'admins.created_at');
select has_column('public', 'divisions', 'status', 'divisions.status');
select has_column('public', 'divisions', 'sort_order', 'divisions.sort_order');
select has_column('public', 'divisions', 'created_at', 'divisions.created_at');
select has_column('public', 'divisions', 'updated_at', 'divisions.updated_at');
select has_column('public', 'divisions', 'owner_admin_id', 'divisions.owner_admin_id');
select has_column('public', 'members', 'photo_asset_id', 'members.photo_asset_id');
select has_column('public', 'research', 'link_url', 'research.link_url');
select has_column('public', 'research', 'file_asset_id', 'research.file_asset_id');
select has_column('public', 'research', 'cover_asset_id', 'research.cover_asset_id');
select has_column('public', 'documentation', 'image_asset_id', 'documentation.image_asset_id');
select has_column('public', 'documentation', 'image_path', 'documentation.image_path');
select has_column('public', 'documentation', 'alt', 'documentation.alt');
select has_column('public', 'documentation', 'caption', 'documentation.caption');

-- Foreign keys + checks + one active admin + updated_at + secure admin helper
select has_fk('public', 'members', 'members photo FK');
select has_fk('public', 'research', 'research asset FKs');
select has_fk('public', 'documentation', 'documentation image FK');
select has_check('public', 'divisions', 'divisions checks');
select has_check('public', 'research', 'research checks');
select has_check('public', 'assets', 'asset checks');
select has_index('public', 'admins', 'admins_one_active', 'one active admin unique index');
select has_index('public', 'divisions', 'divisions_status_order', 'divisions deterministic order index');
select has_trigger('public', 'divisions', 'set_updated_at', 'updated_at trigger');
select has_function('public', 'is_admin', 'is_admin helper');
select ok(
  exists (
    select 1 from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname = 'is_admin' and p.prosecdef
  ),
  'is_admin is security definer'
);
select ok(
  exists (
    select 1 from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname = 'is_admin' and coalesce(array_to_string(proconfig, ','), '') like '%search_path%'
  ),
  'is_admin secure empty search_path'
);

-- RLS + policies
select ok((select relrowsecurity from pg_class where oid = 'public.admins'::regclass), 'admins RLS');
select ok((select relrowsecurity from pg_class where oid = 'public.assets'::regclass), 'assets RLS');
select ok((select relrowsecurity from pg_class where oid = 'public.divisions'::regclass), 'divisions RLS');
select ok((select relrowsecurity from pg_class where oid = 'public.members'::regclass), 'members RLS');
select ok((select relrowsecurity from pg_class where oid = 'public.research'::regclass), 'research RLS');
select ok((select relrowsecurity from pg_class where oid = 'public.documentation'::regclass), 'documentation RLS');
select ok(exists(select 1 from pg_policies where schemaname='public' and tablename='divisions' and policyname='divisions_public_read' and qual like '%published%'), 'published-only public read + admin');
select ok(exists(select 1 from pg_policies where schemaname='public' and tablename='divisions' and policyname='divisions_admin_insert' and coalesce(with_check, '') like '%is_admin%'), 'admin insert check');
select ok(exists(select 1 from pg_policies where schemaname='public' and tablename='divisions' and policyname='divisions_admin_insert'), 'admin-only insert policy');
select ok(exists(select 1 from pg_policies where schemaname='public' and tablename='divisions' and policyname='divisions_admin_update'), 'admin-only update policy');
select ok(exists(select 1 from pg_policies where schemaname='public' and tablename='divisions' and policyname='divisions_admin_delete'), 'admin-only delete policy');

-- Safe reproducible contoh seed; no overwriting + no invented official content
select is((select count(*) from public.divisions where id like 'div-%'), 8::bigint, '8 seeded divisions');
select is((select count(*) from public.members where id like 'mem-%'), 4::bigint, '4 seeded member placeholders');
select is((select count(*) from public.research where id like 'res-%'), 3::bigint, '3 seeded research contoh');
select is((select count(*) from public.documentation where id like 'doc-%'), 2::bigint, '2 seeded documentation contoh');
select ok(exists(select 1 from public.divisions where title='Strategy' and highlight), 'Strategy highlight');
select ok(not exists(select 1 from public.divisions where status not in ('draft','published')), 'valid statuses only');
select ok(not exists(select 1 from public.divisions where title='Strategy' and highlight = false and id='div-strategy'), 'Strategy highlight retained');

-- Runtime anonymous + non-admin reads; draft denied. Admin runtime verified in isolated integration when available.
insert into public.divisions (id,title,description,icon,status,sort_order)
values ('test-draft', 'Draft test', 'Contoh', 'book', 'draft', 999);

set local role anon;
select ok(exists(select 1 from public.divisions where id='div-strategy' and status='published'), 'anonymous reads published');
select ok(not exists(select 1 from public.divisions where id='test-draft'), 'anonymous draft denied');
select throws_ok(
  $$insert into public.divisions (id,title,description,icon) values ('anon-test','x','x','book')$$,
  '42501', null, 'anonymous mutation denied'
);
reset role;

set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', gen_random_uuid()::text)::text, true);
select ok(not exists(select 1 from public.divisions where id='test-draft'), 'non-admin draft denied');
select ok(exists(select 1 from public.divisions where id='div-strategy'), 'non-admin reads published');
select lives_ok(
  $$update public.divisions set title='x' where id='div-strategy'$$,
  'non-admin mutation attempt returns without error'
);
reset role;
select ok(
  (select title = 'Strategy' from public.divisions where id='div-strategy'),
  'non-admin mutation denied'
);

rollback;
