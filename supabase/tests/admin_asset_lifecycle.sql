begin;
select plan(30);

select has_table('public', 'asset_object_lifecycle', 'durable path reservations');
select ok((select relrowsecurity from pg_class where oid = 'public.asset_object_lifecycle'::regclass), 'lifecycle RLS enabled');
select ok(not has_table_privilege('authenticated', 'public.asset_object_lifecycle', 'UPDATE'), 'no direct journal mutations');
select ok(not has_function_privilege('anon', 'public.prepare_asset_object_cleanup(text)', 'EXECUTE'), 'anonymous cannot invoke cleanup');
select ok(not (select prosecdef from pg_proc where oid = 'public.prepare_asset_object_cleanup(text)'::regprocedure), 'public RPC is invoker');

-- Isolated fixtures; all changes, including the existing admin membership, roll back.
update public.admins set is_active = false where is_active;
insert into auth.users(id) values ('00000000-0000-0000-0000-000000000111');
insert into public.admins(user_id) values ('00000000-0000-0000-0000-000000000111');
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000111","role":"authenticated"}', true);

select is(public.reserve_asset_object_upload('image/00000000-0000-0000-0000-000000000112/00000000-0000-0000-0000-000000000113.png', '00000000-0000-0000-0000-000000000112'), true, 'reserve upload before Storage write');
select is((select state from public.asset_object_lifecycle where asset_id='00000000-0000-0000-0000-000000000112'), 'pending', 'crashed upload is durably tracked');
select is(public.reserve_asset_object_upload('image/00000000-0000-0000-0000-000000000112/00000000-0000-0000-0000-000000000113.png', '00000000-0000-0000-0000-000000000112'), false, 'reservation cannot be reacquired');
insert into public.assets(id,kind,mime,size_bytes,storage_path,bucket)
values ('00000000-0000-0000-0000-000000000112','image','image/png',1,'image/00000000-0000-0000-0000-000000000112/00000000-0000-0000-0000-000000000113.png','admin-assets');
select is((select state from public.asset_object_lifecycle where asset_id='00000000-0000-0000-0000-000000000112'), 'active', 'metadata adopts its pending reservation');
select is(public.prepare_asset_object_cleanup('image/00000000-0000-0000-0000-000000000112/00000000-0000-0000-0000-000000000113.png'), false, 'active object cannot be cleaned');
select throws_ok(
  $$insert into public.assets(kind,mime,size_bytes,storage_path,bucket) values ('image','image/png',1,'image/00000000-0000-0000-0000-000000000112/00000000-0000-0000-0000-000000000113.png','admin-assets')$$,
  '23505', null, 'active path cannot have another owner'
);
select throws_ok($$update public.assets set kind='pdf' where id='00000000-0000-0000-0000-000000000112'$$, '23514', null, 'kind immutable at database boundary');

update public.assets set storage_path='image/00000000-0000-0000-0000-000000000112/00000000-0000-0000-0000-000000000114.png'
where id='00000000-0000-0000-0000-000000000112';
select is((select state from public.asset_object_lifecycle where storage_path like '%113.png'), 'retired', 'replace retires old path atomically');
select ok((select cleaned_at is null from public.asset_object_lifecycle where storage_path like '%113.png'), 'retired path starts in durable retry queue');
select throws_ok(
  $$update public.assets set storage_path='image/00000000-0000-0000-0000-000000000112/00000000-0000-0000-0000-000000000113.png' where id='00000000-0000-0000-0000-000000000112'$$,
  '23505', null, 'even original owner cannot reactivate retired path'
);
select is(public.prepare_asset_object_cleanup('image/00000000-0000-0000-0000-000000000112/00000000-0000-0000-0000-000000000113.png'), true, 'retirement is idempotent');
select is(public.complete_asset_object_cleanup('image/00000000-0000-0000-0000-000000000112/00000000-0000-0000-0000-000000000113.png'), true, 'absent retired object acknowledged');
select ok((select cleaned_at is not null from public.asset_object_lifecycle where storage_path like '%113.png'), 'completion persisted');
select throws_ok(
  $$insert into storage.objects(bucket_id,name) values ('admin-assets','image/00000000-0000-0000-0000-000000000112/00000000-0000-0000-0000-000000000113.png')$$,
  '42501', null, 'late Storage insertion cannot resurrect an acknowledged retired path'
);
select throws_ok(
  $$insert into storage.objects(bucket_id,name) values ('admin-assets','image/unregistered/new.png')$$,
  '42501', null, 'Storage insertion must hold a live reservation'
);

insert into public.members(id,name,role,photo_asset_id) values ('lifecycle-test','Test','Test','00000000-0000-0000-0000-000000000112');
select throws_ok($$delete from public.assets where id='00000000-0000-0000-0000-000000000112'$$, '23503', null, 'FK still prevents referenced deletion');
select is((select state from public.asset_object_lifecycle where storage_path like '%114.png'), 'active', 'failed delete rolls retirement back');
delete from public.members where id='lifecycle-test';
delete from public.assets where id='00000000-0000-0000-0000-000000000112';
select is((select state from public.asset_object_lifecycle where storage_path like '%114.png'), 'retired', 'delete retires last path in same transaction');

select is(public.prepare_asset_object_cleanup('../unrelated'), false, 'unsafe cleanup path rejected');
select is(public.complete_asset_object_cleanup('missing'), false, 'missing acknowledgement is not success');
select is(public.reserve_asset_object_upload('image/00000000-0000-0000-0000-000000000112/00000000-0000-0000-0000-000000000115.png', '00000000-0000-0000-0000-000000000112'), true, 'second pending upload');
reset role;
update public.asset_object_lifecycle set expires_at = now() - interval '1 second' where state='pending';
set local role authenticated;
select is(public.retire_expired_asset_uploads(), 1, 'expired crashed upload becomes retryable');
select is((select state from public.asset_object_lifecycle where storage_path like '%115.png'), 'retired', 'expired reservation cannot be adopted');
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000999","role":"authenticated"}', true);
select is((select count(*) from public.asset_object_lifecycle), 0::bigint, 'non-admin cannot see private cleanup paths');
select throws_ok($$select public.prepare_asset_object_cleanup('anything')$$, '42501', null, 'non-admin denied by privileged implementation');
reset role;

select * from finish();
rollback;
