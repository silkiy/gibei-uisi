begin;
select plan(15);
select has_table('public', 'password_attempt_windows', 'durable Auth attempt state exists');
select has_function('public', 'hook_password_verification_attempt', array['jsonb'], 'password hook exists');
select ok(not has_function_privilege('anon', 'public.hook_password_verification_attempt(jsonb)', 'execute'), 'anonymous callers cannot invoke hook');
select ok(not has_function_privilege('authenticated', 'public.hook_password_verification_attempt(jsonb)', 'execute'), 'signed-in callers cannot invoke hook');
select ok(has_function_privilege('supabase_auth_admin', 'public.hook_password_verification_attempt(jsonb)', 'execute'), 'Auth service can invoke hook');
select ok(not has_table_privilege('anon', 'public.password_attempt_windows', 'select'), 'no anonymous attempt reads');
select ok(not has_table_privilege('authenticated', 'public.password_attempt_windows', 'update'), 'no caller counter resets');
select ok((select relrowsecurity from pg_class where oid='public.password_attempt_windows'::regclass), 'attempt state has RLS enabled');
insert into auth.users(id) values ('54be1f39-d182-4d98-9f52-b4603cc5d2be');
-- Local postgres cannot SET ROLE to the managed Auth service role. Privileges
-- are asserted above; actual Auth-service invocation is exercised over HTTP.
select is(public.hook_password_verification_attempt('{"user_id":"54be1f39-d182-4d98-9f52-b4603cc5d2be","valid":true}') ->> 'decision', 'continue', 'valid password starts normally');
do $test$ begin
  for i in 1..10 loop
    perform public.hook_password_verification_attempt('{"user_id":"54be1f39-d182-4d98-9f52-b4603cc5d2be","valid":false}');
  end loop;
end $test$;
create temp table window_before_locked_call as select window_started_at from public.password_attempt_windows where user_id='54be1f39-d182-4d98-9f52-b4603cc5d2be';
select is(public.hook_password_verification_attempt('{"user_id":"54be1f39-d182-4d98-9f52-b4603cc5d2be","valid":true}') ->> 'decision', 'reject', 'ten failures temporarily block even a later correct guess');
select is(public.hook_password_verification_attempt('{"user_id":"54be1f39-d182-4d98-9f52-b4603cc5d2be","valid":false}') ->> 'should_logout_user', 'false', 'attackers cannot revoke an already legitimate session');
select is((select window_started_at::text from public.password_attempt_windows where user_id='54be1f39-d182-4d98-9f52-b4603cc5d2be'), (select window_started_at::text from window_before_locked_call), 'blocked retries do not extend the cooldown window');
select is((select attempts from public.password_attempt_windows where user_id='54be1f39-d182-4d98-9f52-b4603cc5d2be'), 10, 'locked calls do not grow the counter');
update public.password_attempt_windows set window_started_at=clock_timestamp()-interval '6 minutes';
select is(public.hook_password_verification_attempt('{"user_id":"54be1f39-d182-4d98-9f52-b4603cc5d2be","valid":true}') ->> 'decision', 'continue', 'cooldown permits valid password again');
select is((select attempts from public.password_attempt_windows where user_id='54be1f39-d182-4d98-9f52-b4603cc5d2be'), 0, 'successful login resets failures');
select * from finish();
rollback;
