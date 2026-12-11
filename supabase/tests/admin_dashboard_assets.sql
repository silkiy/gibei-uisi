begin;

select plan(12);

select has_table('storage', 'objects', 'storage objects table');
select has_table('storage', 'buckets', 'storage buckets table');
select has_column('storage', 'buckets', 'public', 'bucket public flag');
select ok(
  exists(select 1 from storage.buckets where id='admin-assets' and name='admin-assets' and public = false),
  'admin-assets bucket exists + private'
);
select ok(to_regclass('public.admin-assets') is null, 'no public raw directory');

select ok(
  (select relrowsecurity from pg_class where oid='storage.objects'::regclass),
  'storage.objects RLS enabled'
);
select ok(
  exists(select 1 from pg_policies where schemaname='storage' and tablename='objects' and policyname='admin_assets_storage_admin_all' and cmd='ALL'),
  'admin storage all policy'
);
select ok(
  exists(select 1 from pg_policies where schemaname='storage' and tablename='objects' and policyname='admin_assets_storage_admin_all' and coalesce(qual,'') like '%is_admin%'),
  'admin policy uses is_admin'
);
select ok(
  exists(select 1 from pg_policies where schemaname='storage' and tablename='objects' and policyname='admin_assets_storage_admin_all' and coalesce(with_check,'') like '%is_admin%'),
  'admin policy with check uses is_admin'
);
select ok(
  exists(select 1 from pg_policies where schemaname='storage' and tablename='objects' and policyname='admin_assets_storage_public_read' and cmd='SELECT'),
  'public read policy'
);
select ok(
  exists(select 1 from pg_policies where schemaname='storage' and tablename='objects' and policyname='admin_assets_storage_public_read' and qual like '%is_public%' and qual like '%published%'),
  'public read requires is_public + published'
);
select ok(
  exists(select 1 from pg_policies where schemaname='storage' and tablename='objects' and policyname='admin_assets_storage_public_read' and qual like '%members%' and qual like '%research%' and qual like '%documentation%'),
  'public read references member/research/documentation'
);
rollback;
