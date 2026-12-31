-- EXPERIMENT ONLY: installed exclusively by signed-upload-quarantine.mjs in a
-- newly generated local stack. Not a migration or production intent contract.
create schema quarantine_proof;
create table quarantine_proof.reservations (
  path text primary key,
  state text not null default 'receiving' check (state in ('receiving', 'claimed', 'retired')),
  expires_at timestamptz not null default now() + interval '10 minutes'
);
create table quarantine_proof.controls (guarded boolean not null);
insert into quarantine_proof.controls values (false);
revoke all on schema quarantine_proof from public, anon, authenticated;
revoke all on all tables in schema quarantine_proof from public, anon, authenticated;

insert into storage.buckets(id, name, public, file_size_limit, allowed_mime_types)
values ('quarantine-proof', 'quarantine-proof', false, 20971520, array['image/png']);
-- Fixture teardown through the Storage API needs bucket SELECT + DELETE.
-- Scope to this disposable bucket/admin only; never applied by app migrations.
create policy quarantine_proof_bucket_read on storage.buckets for select to authenticated
using (id = 'quarantine-proof' and public.is_admin());
create policy quarantine_proof_bucket_delete on storage.buckets for delete to authenticated
using (id = 'quarantine-proof' and public.is_admin());

create function quarantine_proof.can_upload(p_path text)
returns boolean language sql stable security definer set search_path = ''
as $$
  select public.is_admin() and exists (
    select 1 from quarantine_proof.reservations
    where path = p_path and state = 'receiving' and expires_at > now()
  );
$$;
revoke all on function quarantine_proof.can_upload(text) from public, anon, authenticated;
grant usage on schema quarantine_proof to authenticated;
grant execute on function quarantine_proof.can_upload(text) to authenticated;
create policy quarantine_proof_admin on storage.objects for all to authenticated
using (bucket_id = 'quarantine-proof' and public.is_admin())
with check (bucket_id = 'quarantine-proof' and quarantine_proof.can_upload(name));

create function quarantine_proof.guard_insert()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare reservation_state text; reservation_expiry timestamptz;
begin
  if new.bucket_id <> 'quarantine-proof' then return new; end if;
  -- Control experiment first: the same signed capability is tested without
  -- this lock/state guard, then with it enabled. Never used by app migrations.
  if not (select guarded from quarantine_proof.controls) then return new; end if;
  if tg_op = 'UPDATE' then raise insufficient_privilege; end if;
  select state, expires_at into reservation_state, reservation_expiry
  from quarantine_proof.reservations where path = new.name for share;
  if not found or reservation_state <> 'receiving' or reservation_expiry <= clock_timestamp()
  then raise insufficient_privilege; end if;
  -- Deterministic test barrier AFTER the reservation lock, not a timing guess.
  if new.name = 'race.png' then perform pg_advisory_xact_lock(7242011); end if;
  return new;
end;
$$;
revoke all on function quarantine_proof.guard_insert() from public, anon, authenticated;
create trigger quarantine_proof_guard before insert or update on storage.objects
for each row execute function quarantine_proof.guard_insert();
