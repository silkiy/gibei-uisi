begin;

-- Permanent path reservations also serve as a durable cleanup queue.
-- Fail safely on pre-existing aliases instead of silently choosing an owner.
create table public.asset_object_lifecycle (
  storage_path text primary key,
  asset_id uuid not null,
  state text not null check (state in ('pending', 'active', 'retired')),
  created_at timestamptz not null default now(),
  retired_at timestamptz,
  cleaned_at timestamptz,
  expires_at timestamptz,
  attempts integer not null default 0 check (attempts >= 0),
  last_attempt_at timestamptz,
  check ((state = 'active' and retired_at is null and cleaned_at is null)
    or (state = 'pending' and retired_at is null and cleaned_at is null and expires_at is not null)
    or (state = 'retired' and retired_at is not null))
);
insert into public.asset_object_lifecycle(storage_path, asset_id, state)
select storage_path, id, 'active' from public.assets;

create index asset_object_cleanup_pending
on public.asset_object_lifecycle(last_attempt_at nulls first, created_at, storage_path)
where state = 'retired' and cleaned_at is null;

alter table public.asset_object_lifecycle enable row level security;
revoke all on public.asset_object_lifecycle from public, anon, authenticated;
grant select on public.asset_object_lifecycle to authenticated;
create policy asset_object_lifecycle_admin_read on public.asset_object_lifecycle
for select to authenticated using (public.is_admin());

create schema if not exists private;
create function private.track_asset_object_lifecycle()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' then
    if new.id <> old.id or new.kind <> old.kind then
      raise exception 'Asset identity is immutable' using errcode = '23514';
    end if;
    if new.storage_path = old.storage_path then return new; end if;
  end if;
  if tg_op <> 'DELETE' then
    -- Adopt only our unexpired upload reservation; a retired path is never reused.
    update public.asset_object_lifecycle set state = 'active', expires_at = null
    where storage_path = new.storage_path and asset_id = new.id
      and state = 'pending' and expires_at > now();
    if not found then
      insert into public.asset_object_lifecycle(storage_path, asset_id, state)
      values (new.storage_path, new.id, 'active');
    end if;
  end if;
  if tg_op <> 'INSERT' then
    update public.asset_object_lifecycle
    set state = 'retired', retired_at = now()
    where storage_path = old.storage_path and asset_id = old.id and state = 'active';
    if not found then raise exception 'Asset path reservation missing' using errcode = '23514'; end if;
  end if;
  if tg_op = 'DELETE' then return old; end if;
  return new;
end;
$$;
revoke all on function private.track_asset_object_lifecycle() from public, anon, authenticated;
create trigger track_asset_object_lifecycle before insert or update or delete on public.assets
for each row execute function private.track_asset_object_lifecycle();

create function private.reserve_asset_object_upload(p_storage_path text, p_asset_id uuid)
returns boolean language plpgsql security definer set search_path = ''
as $$
begin
  if not public.is_admin() then raise insufficient_privilege; end if;
  if p_storage_path is null or p_asset_id is null or p_storage_path !~
    '^(image|pdf|slide|document)/[0-9a-f-]{36}/[0-9a-f-]{36}\.(jpg|png|webp|pdf|ppt|pptx|doc|docx|txt)$'
    or split_part(p_storage_path, '/', 2) <> p_asset_id::text
  then return false; end if;
  insert into public.asset_object_lifecycle(storage_path, asset_id, state, expires_at)
  values (p_storage_path, p_asset_id, 'pending', now() + interval '1 hour')
  on conflict (storage_path) do nothing;
  return found;
end;
$$;

create function private.prepare_asset_object_cleanup(p_storage_path text)
returns boolean language plpgsql security definer set search_path = ''
as $$
declare path_state text;
begin
  if not public.is_admin() then raise insufficient_privilege; end if;
  select state into path_state from public.asset_object_lifecycle
  where storage_path = p_storage_path for update;
  if found then
    if path_state = 'active' then return false; end if;
    update public.asset_object_lifecycle
    set state = 'retired', retired_at = coalesce(retired_at, now()), expires_at = null,
        attempts = attempts + 1, last_attempt_at = clock_timestamp()
    where storage_path = p_storage_path;
    return true;
  end if;
  -- Only generated upload paths may be retired without existing metadata.
  if p_storage_path is null or p_storage_path !~
    '^(image|pdf|slide|document)/[0-9a-f-]{36}/[0-9a-f-]{36}\.(jpg|png|webp|pdf|ppt|pptx|doc|docx|txt)$'
    or split_part(p_storage_path, '/', 2) !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
  then return false; end if;
  -- Unique reservation serializes this against a concurrent assets INSERT/UPDATE.
  insert into public.asset_object_lifecycle(storage_path, asset_id, state, retired_at)
  values (p_storage_path, split_part(p_storage_path, '/', 2)::uuid, 'retired', now())
  on conflict (storage_path) do nothing;
  select state into path_state from public.asset_object_lifecycle
  where storage_path = p_storage_path for update;
  if path_state <> 'retired' then return false; end if;
  update public.asset_object_lifecycle set attempts = attempts + 1, last_attempt_at = clock_timestamp()
  where storage_path = p_storage_path;
  return true;
end;
$$;

create function private.retire_expired_asset_uploads()
returns integer language plpgsql security definer set search_path = ''
as $$
declare retired_count integer;
begin
  if not public.is_admin() then raise insufficient_privilege; end if;
  with expired as (
    select storage_path from public.asset_object_lifecycle
    where state = 'pending' and expires_at <= now()
    order by expires_at, storage_path limit 10 for update skip locked
  )
  update public.asset_object_lifecycle lifecycle
  set state = 'retired', retired_at = now(), expires_at = null
  from expired where lifecycle.storage_path = expired.storage_path;
  get diagnostics retired_count = row_count;
  return retired_count;
end;
$$;

create function private.complete_asset_object_cleanup(p_storage_path text)
returns boolean language plpgsql security definer set search_path = ''
as $$
begin
  if not public.is_admin() then raise insufficient_privilege; end if;
  update public.asset_object_lifecycle
  set cleaned_at = coalesce(cleaned_at, now())
  where storage_path = p_storage_path and state = 'retired'
    and not exists (
      select 1 from storage.objects
      where bucket_id = 'admin-assets' and name = p_storage_path
    );
  return found;
end;
$$;

-- Definer functions stay in a non-exposed schema; public RPC wrappers are invokers.
revoke all on function private.reserve_asset_object_upload(text, uuid) from public, anon;
revoke all on function private.retire_expired_asset_uploads() from public, anon;
revoke all on function private.prepare_asset_object_cleanup(text) from public, anon;
revoke all on function private.complete_asset_object_cleanup(text) from public, anon;
grant usage on schema private to authenticated;
grant execute on function private.reserve_asset_object_upload(text, uuid) to authenticated;
grant execute on function private.retire_expired_asset_uploads() to authenticated;
grant execute on function private.prepare_asset_object_cleanup(text) to authenticated;
grant execute on function private.complete_asset_object_cleanup(text) to authenticated;

create function public.reserve_asset_object_upload(p_storage_path text, p_asset_id uuid)
returns boolean language sql security invoker set search_path = ''
as $$ select private.reserve_asset_object_upload(p_storage_path, p_asset_id); $$;
create function public.retire_expired_asset_uploads()
returns integer language sql security invoker set search_path = ''
as $$ select private.retire_expired_asset_uploads(); $$;
create function public.prepare_asset_object_cleanup(p_storage_path text)
returns boolean language sql security invoker set search_path = ''
as $$ select private.prepare_asset_object_cleanup(p_storage_path); $$;
create function public.complete_asset_object_cleanup(p_storage_path text)
returns boolean language sql security invoker set search_path = ''
as $$ select private.complete_asset_object_cleanup(p_storage_path); $$;
revoke all on function public.reserve_asset_object_upload(text, uuid) from public, anon;
revoke all on function public.retire_expired_asset_uploads() from public, anon;
revoke all on function public.prepare_asset_object_cleanup(text) from public, anon;
revoke all on function public.complete_asset_object_cleanup(text) from public, anon;
grant execute on function public.reserve_asset_object_upload(text, uuid) to authenticated;
grant execute on function public.retire_expired_asset_uploads() to authenticated;
grant execute on function public.prepare_asset_object_cleanup(text) to authenticated;
grant execute on function public.complete_asset_object_cleanup(text) to authenticated;

-- Hold a shared reservation lock until the Storage INSERT commits. An RLS
-- snapshot alone cannot prevent an upload already in flight from arriving after
-- retirement/acknowledgement and leaving an untracked late object.
create function private.guard_asset_object_insert()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare path_state text;
begin
  if new.bucket_id <> 'admin-assets' then return new; end if;
  select state into path_state from public.asset_object_lifecycle
  where storage_path = new.name for share;
  if not found or path_state = 'retired' then
    raise exception 'A live upload reservation is required' using errcode = '42501';
  end if;
  return new;
end;
$$;
revoke all on function private.guard_asset_object_insert() from public, anon, authenticated;
create trigger guard_admin_asset_object_insert before insert on storage.objects
for each row execute function private.guard_asset_object_insert();

-- Existing permissive admin policy remains necessary; these restrictions cannot grant access.
create policy admin_assets_delete_retired_only on storage.objects
as restrictive for delete to authenticated
using (bucket_id <> 'admin-assets' or exists (
  select 1 from public.asset_object_lifecycle lifecycle
  where lifecycle.storage_path = storage.objects.name and lifecycle.state = 'retired'
));
create policy admin_assets_no_retired_insert on storage.objects
as restrictive for insert to authenticated
with check (bucket_id <> 'admin-assets' or not exists (
  select 1 from public.asset_object_lifecycle lifecycle
  where lifecycle.storage_path = storage.objects.name and lifecycle.state = 'retired'
));
-- Replacements INSERT a fresh object. Direct move/overwrite of an active object
-- would bypass its immutable path reservation, so this bucket disallows UPDATE.
create policy admin_assets_no_object_update on storage.objects
as restrictive for update to authenticated
using (bucket_id <> 'admin-assets')
with check (bucket_id <> 'admin-assets');

commit;

-- Local rollback must remove these three restrictive Storage policies, the assets
-- assets/Storage triggers and their private functions, all RPC wrappers and their private
-- functions, then the lifecycle table. Do not remove reservations on a live stack:
-- doing so re-enables unsafe path reuse and loses pending cleanup work.
