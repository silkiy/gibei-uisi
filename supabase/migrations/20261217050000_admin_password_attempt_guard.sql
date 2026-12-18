begin;

-- Auth-service-only state: at most one row per existing Auth user. No emails,
-- passwords, IPs or tokens are stored, and public clients cannot reset counters.
create table public.password_attempt_windows (
  user_id uuid primary key references auth.users(id) on delete cascade,
  window_started_at timestamptz not null default clock_timestamp(),
  attempts integer not null default 0 check (attempts between 0 and 10)
);
alter table public.password_attempt_windows enable row level security;
revoke all on public.password_attempt_windows from public, anon, authenticated;
grant select, insert, update on public.password_attempt_windows to supabase_auth_admin;
create policy password_windows_auth_service on public.password_attempt_windows
  for all to supabase_auth_admin using (true) with check (true);

-- Official Password Verification Hook contract. Activate separately in Auth
-- configuration only AFTER this migration; never expose it as a public RPC.
create function public.hook_password_verification_attempt(event jsonb)
returns jsonb language plpgsql
set search_path = ''
as $hook$
declare
  target uuid := (event->>'user_id')::uuid;
  current_window public.password_attempt_windows;
  checked_at timestamptz := clock_timestamp();
begin
  if target is null or jsonb_typeof(event->'valid') is distinct from 'boolean' then
    raise exception 'Invalid Auth hook event';
  end if;
  insert into public.password_attempt_windows(user_id) values (target)
    on conflict (user_id) do nothing;
  select * into strict current_window from public.password_attempt_windows
    where user_id=target for update;
  if checked_at >= current_window.window_started_at + interval '5 minutes' then
    current_window.attempts := 0;
    current_window.window_started_at := checked_at;
  end if;
  if current_window.attempts >= 10 then
    -- Do not revoke a legitimate existing session or extend a lock on retry.
    return jsonb_build_object('decision','reject','message','Invalid login credentials.','should_logout_user',false);
  end if;
  update public.password_attempt_windows
    set attempts = case when (event->>'valid')::boolean then 0 else current_window.attempts + 1 end,
        window_started_at = current_window.window_started_at
    where user_id=target;
  return jsonb_build_object('decision','continue');
end
$hook$;
revoke all on function public.hook_password_verification_attempt(jsonb) from public, anon, authenticated;
grant usage on schema public to supabase_auth_admin;
grant execute on function public.hook_password_verification_attempt(jsonb) to supabase_auth_admin;

-- Rollback: disable the Auth hook first, then drop function and table. Never
-- drop/alter Auth users, admin memberships, content or Storage to roll it back.
commit;
