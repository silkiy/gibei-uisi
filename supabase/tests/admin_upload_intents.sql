begin;
-- These are synthetic metadata-only rows, with no backend bytes, and the
-- entire suite rolls back. Emulate the Storage API's deletion transaction flag
-- to exercise RLS/lifecycle independently; production deletes use Storage API.
set local storage.allow_delete_query='true';
select no_plan();
select has_table('public', 'asset_upload_intents', 'persistent upload intent journal');
select ok((select relrowsecurity from pg_class where oid='public.asset_upload_intents'::regclass), 'intent journal has RLS');
select ok(not has_table_privilege('anon', 'public.asset_upload_intents', 'SELECT'), 'anonymous intent metadata denied');
select ok(not has_table_privilege('authenticated', 'public.asset_upload_intents', 'INSERT'), 'no direct intent writes');
select ok(not has_function_privilege('anon', 'public.begin_asset_upload(text,text,text,bigint,text,text,text,uuid,uuid)', 'EXECUTE'), 'anonymous begin RPC denied');
select ok(not (select public from storage.buckets where id='admin-quarantine'), 'quarantine bucket is private');

update public.admins set is_active=false where is_active;
insert into auth.users(id) values ('00000000-0000-0000-0000-000000000331');
insert into public.admins(user_id) values ('00000000-0000-0000-0000-000000000331');
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000331","role":"authenticated"}', true);
create temp table intent_one as select * from public.begin_asset_upload('image','test.png','image/png',67,'Test alt',null,null,null,gen_random_uuid());
select is((select state from intent_one), 'receiving', 'new intent starts receiving');
select ok((select quarantine_path <> final_path from intent_one), 'quarantine and final paths differ');
select is((select state from public.asset_object_lifecycle where storage_path=(select final_path from intent_one)), 'pending', 'final path reserved before Storage write');
select is((select id from public.begin_asset_upload('image','test.png','image/png',67,'Test alt',null,null,null,(select request_key from intent_one))), (select id from intent_one), 'lost begin response replay returns same intent');
select throws_ok($$select public.begin_asset_upload('image','changed.png','image/png',67,'Test alt',null,null,null,(select request_key from intent_one))$$,
  '22023', null, 'request key cannot be reused for different input');
select is(public.prepare_asset_object_cleanup((select final_path from intent_one)), false, 'legacy cleanup cannot retire a live intent final path');
select throws_ok(
  $$insert into storage.objects(bucket_id,name) select 'admin-quarantine','unregistered/upload.bin'$$,
  '42501', null, 'unregistered quarantine path denied'
);
select lives_ok(
  $$insert into storage.objects(bucket_id,name) select 'admin-quarantine',quarantine_path from intent_one$$,
  'receiving intent permits reserved quarantine insert'
);
reset role;
select throws_ok(
  $$update storage.objects set metadata='{}' where bucket_id='admin-quarantine' and name=(select quarantine_path from intent_one)$$,
  '42501', null, 'quarantine cannot be overwritten'
);
set local role authenticated;
create temp table claimed_one as select * from public.claim_asset_upload((select id from intent_one));
select is((select state from claimed_one), 'claimed', 'claim persisted');
select ok((select claim_token is not null from claimed_one), 'claim receives a server token');
select is((select count(*) from public.claim_asset_upload((select id from intent_one))), 0::bigint, 'second finalizer cannot claim');
select throws_ok(
  $$insert into storage.objects(bucket_id,name) select 'admin-quarantine',quarantine_path from intent_one$$,
  '42501', null, 'claim closes even a still-valid signed upload path'
);
select is(public.apply_asset_upload((select id from intent_one),gen_random_uuid(),'image/png',67), false, 'wrong claim token cannot apply');
select is(public.apply_asset_upload((select id from intent_one),(select claim_token from claimed_one),'image/png',68), false, 'measured size must match bound upload');
-- Actual final Storage bytes are verified by the server/integration layer;
-- SQL independently requires a final object row before metadata publication.
select is(public.apply_asset_upload((select id from intent_one),(select claim_token from claimed_one),'image/png',67), false, 'missing final object cannot be published');
insert into storage.objects(bucket_id,name) select 'admin-assets',final_path from intent_one;
select is(public.apply_asset_upload((select id from intent_one),(select claim_token from claimed_one),'image/png',67), true, 'asset metadata and applied intent commit together');
select is((select state from public.asset_upload_intents where id=(select id from intent_one)), 'applied', 'applied result persists for retry');
select is(public.apply_asset_upload((select id from intent_one),(select claim_token from claimed_one),'image/png',67), true, 'replay returns applied without another write');
select is((select count(*) from public.assets where id=(select asset_id from intent_one)), 1::bigint, 'replay never creates a second asset');
select is(public.retire_asset_upload((select id from intent_one)), false, 'applied asset cannot be retired as a failed upload');
select is(public.complete_asset_upload_cleanup((select id from intent_one)), false, 'existing quarantine bytes prevent acknowledgement');
delete from storage.objects where bucket_id='admin-quarantine' and name=(select quarantine_path from intent_one);
select is(public.complete_asset_upload_cleanup((select id from intent_one)), true, 'empty quarantine acknowledged without deleting active final bytes');
select is((select state from public.asset_object_lifecycle where storage_path=(select final_path from intent_one)), 'active', 'cleanup preserves active final path');

create temp table replacement_one as select * from public.begin_asset_upload('image','next.png','image/png',67,'Next alt',null,null,(select asset_id from intent_one),gen_random_uuid());
create temp table replacement_claim as select * from public.claim_asset_upload((select id from replacement_one));
update public.assets set alt='Newer editor change' where id=(select asset_id from intent_one);
-- A suite runs in one transaction, where set_updated_at() uses the same now().
-- Model an earlier captured version explicitly; HTTP tests cover real commits.
reset role;
update public.asset_upload_intents set previous_updated_at=now()-interval '1 second' where id=(select id from replacement_one);
set local role authenticated;
insert into storage.objects(bucket_id,name) select 'admin-assets',final_path from replacement_one;
select is(public.apply_asset_upload((select id from replacement_one),(select claim_token from replacement_claim),'image/png',67), false, 'stale replacement cannot overwrite newer metadata');
select is((select alt from public.assets where id=(select asset_id from intent_one)), 'Newer editor change', 'stale failure preserves winner');
reset role;
update public.asset_upload_intents set claim_expires_at=now()-interval '1 second' where id=(select id from replacement_one);
set local role authenticated;
select is(public.retire_asset_upload((select id from replacement_one)), true, 'expired finalizer can be retired');
select is((select state from public.asset_object_lifecycle where storage_path=(select final_path from replacement_one)), 'retired', 'failed final path retired with intent');
select is(public.complete_asset_upload_cleanup((select id from replacement_one)), false, 'cleanup cannot acknowledge existing failed final object');
delete from storage.objects where bucket_id='admin-assets' and name=(select final_path from replacement_one);
select is(public.complete_asset_upload_cleanup((select id from replacement_one)), true, 'retired intent acknowledged after actual absence');

create temp table quota_one as select * from public.begin_asset_upload('pdf','one.pdf','application/pdf',20,'Test',null,null,null,gen_random_uuid());
create temp table quota_two as select * from public.begin_asset_upload('pdf','two.pdf','application/pdf',20,'Test',null,null,null,gen_random_uuid());
create temp table quota_three as select * from public.begin_asset_upload('pdf','three.pdf','application/pdf',20,'Test',null,null,null,gen_random_uuid());
select throws_ok($$select public.begin_asset_upload('pdf','four.pdf','application/pdf',20,'Test',null,null,null,gen_random_uuid())$$,
  '54000', null, 'outstanding quarantine intents are capped');
reset role;
update public.asset_upload_intents set expires_at=now()-interval '1 second' where id=(select id from quota_one);
set local role authenticated;
select is(public.retire_asset_upload((select id from quota_one)), true, 'expired receiving intent retired');
select is(public.complete_asset_upload_cleanup((select id from quota_one)), true, 'unused paths acknowledged');
select lives_ok($$select public.begin_asset_upload('pdf','four.pdf','application/pdf',20,'Test',null,null,null,gen_random_uuid())$$, 'verified cleanup releases a quota slot');

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000999","role":"authenticated"}', true);
select is((select count(*) from public.asset_upload_intents), 0::bigint, 'non-admin cannot read intent paths or tokens');
select throws_ok($$select public.begin_asset_upload('pdf','bad.pdf','application/pdf',20,'Test',null,null,null,gen_random_uuid())$$, '42501', null, 'non-admin cannot begin intent');
select throws_ok($$select public.claim_asset_upload((select id from intent_one))$$, '42501', null, 'non-admin cannot claim intent');
reset role;
select * from finish();
rollback;
