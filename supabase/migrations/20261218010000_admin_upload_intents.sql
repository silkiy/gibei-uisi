begin;

create table public.asset_upload_intents (
  id uuid primary key,
  request_key uuid not null,
  owner_admin_id uuid references public.admins(user_id) on delete set null,
  asset_id uuid not null,
  kind text not null check (kind in ('image','pdf','slide','document')),
  original_name text not null check (length(original_name) between 1 and 255),
  declared_mime text not null check (length(declared_mime) <= 200),
  size_bytes bigint not null check (size_bytes between 1 and 20971520),
  alt text not null check (length(trim(alt)) between 1 and 500),
  caption text check (length(caption) <= 1000),
  title text check (length(title) <= 255),
  previous_path text,
  previous_updated_at timestamptz,
  quarantine_path text not null unique,
  final_path text not null unique,
  state text not null default 'receiving' check (state in ('receiving','claimed','applied','retired')),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '10 minutes',
  claim_token uuid,
  claim_expires_at timestamptz,
  applied_asset jsonb,
  cleaned_at timestamptz,
  unique(owner_admin_id, request_key),
  check ((previous_path is null) = (previous_updated_at is null)),
  check ((state = 'receiving' and claim_token is null and applied_asset is null)
    or (state = 'claimed' and claim_token is not null and claim_expires_at is not null and applied_asset is null)
    or (state = 'applied' and claim_token is not null and applied_asset is not null)
    or (state = 'retired' and applied_asset is null)),
  check (cleaned_at is null or state in ('applied','retired'))
);
create index asset_upload_intents_cleanup on public.asset_upload_intents(created_at, id) where cleaned_at is null;
alter table public.asset_upload_intents enable row level security;
revoke all on public.asset_upload_intents from public, anon, authenticated;
grant select on public.asset_upload_intents to authenticated;
create policy asset_upload_intents_admin_read on public.asset_upload_intents for select to authenticated using (public.is_admin());

insert into storage.buckets(id,name,public,file_size_limit)
values ('admin-quarantine','admin-quarantine',false,20971520)
on conflict (id) do update set public=false, file_size_limit=20971520;

-- Match the existing editor contract: static legacy images only; uploaded
-- media uses image_asset_id. This prevents path references racing retirement.
-- Fail rather than silently deleting any pre-existing unsupported content.
alter table public.documentation add constraint documentation_legacy_image_path
check (image_path is null or image_path in ('/images/hero-community-v3.png','/images/hero-learning-v2.png'));

create function private.begin_asset_upload(
  p_kind text,p_name text,p_mime text,p_size bigint,p_alt text,p_caption text,p_title text,
  p_asset_id uuid,p_request_key uuid
) returns setof public.asset_upload_intents language plpgsql security definer set search_path='' as $$
declare v public.asset_upload_intents; a public.assets; ext text; new_id uuid; target_id uuid; final_name text;
begin
  if not public.is_admin() then raise insufficient_privilege; end if;
  if p_request_key is null or p_kind is null or p_kind not in ('image','pdf','slide','document')
    or p_name is null or length(p_name) not between 1 and 255 or p_name ~ '[[:cntrl:]/:]'
    or position(chr(92) in p_name)>0 or position('..' in p_name)>0 or p_name ~ '^[.~]'
    or p_mime is null or length(p_mime)>200 or p_size is null or p_size<1
    or p_size > (case when p_kind='image' then 5242880 else 20971520 end)
    or p_alt is null or length(trim(p_alt)) not between 1 and 500
    or length(p_caption)>1000 or length(p_title)>255
  then raise invalid_parameter_value; end if;
  ext := lower(substring(p_name from '\.([A-Za-z0-9]+)$'));
  if ext='jpeg' then ext:='jpg'; end if;
  if ext is null or not (
    (p_kind='image' and ext in ('jpg','png','webp')) or
    (p_kind='pdf' and ext='pdf') or (p_kind='slide' and ext in ('ppt','pptx')) or
    (p_kind='document' and ext in ('doc','docx','txt'))
  ) then raise invalid_parameter_value; end if;
  -- Short, global transaction lock: one-active-admin system; no network I/O.
  perform pg_advisory_xact_lock(6823301);
  select * into v from public.asset_upload_intents
  where owner_admin_id=auth.uid() and request_key=p_request_key for update;
  if found then
    if v.kind is distinct from p_kind or v.original_name is distinct from p_name
      or v.declared_mime is distinct from lower(trim(p_mime)) or v.size_bytes is distinct from p_size
      or v.alt is distinct from trim(p_alt) or v.caption is distinct from nullif(trim(p_caption),'')
      or v.title is distinct from nullif(trim(p_title),'')
      or (case when v.previous_path is null then null else v.asset_id end) is distinct from p_asset_id
    then raise invalid_parameter_value; end if;
    return next v; return;
  end if;
  if (select count(*) from public.asset_upload_intents where cleaned_at is null)>=3 then
    raise exception 'Upload queue requires cleanup' using errcode='54000';
  end if;
  new_id:=gen_random_uuid(); target_id:=coalesce(p_asset_id,gen_random_uuid());
  if p_asset_id is not null then
    select * into a from public.assets where id=p_asset_id for share;
    if not found or a.kind<>p_kind then raise invalid_parameter_value; end if;
  end if;
  final_name:=p_kind||'/'||target_id::text||'/'||gen_random_uuid()::text||'.'||ext;
  insert into public.asset_upload_intents(id,request_key,owner_admin_id,asset_id,kind,original_name,declared_mime,
    size_bytes,alt,caption,title,previous_path,previous_updated_at,quarantine_path,final_path)
  values (new_id,p_request_key,auth.uid(),target_id,p_kind,p_name,lower(trim(p_mime)),p_size,trim(p_alt),
    nullif(trim(p_caption),''),nullif(trim(p_title),''),a.storage_path,a.updated_at,new_id::text||'/upload.bin',final_name)
  returning * into v;
  if not private.reserve_asset_object_upload(final_name,target_id) then raise check_violation; end if;
  return next v;
end;
$$;

create function private.claim_asset_upload(p_id uuid)
returns setof public.asset_upload_intents language plpgsql security definer set search_path='' as $$
declare v public.asset_upload_intents;
begin
  if not public.is_admin() then raise insufficient_privilege; end if;
  select * into v from public.asset_upload_intents where id=p_id and owner_admin_id=auth.uid() for update;
  if not found then return; end if;
  if v.state='applied' then return next v; return; end if;
  if v.state<>'receiving' or v.expires_at<=clock_timestamp() then return; end if;
  update public.asset_upload_intents set state='claimed',claim_token=gen_random_uuid(),
    claim_expires_at=clock_timestamp()+interval '10 minutes' where id=p_id returning * into v;
  return next v;
end;
$$;

create function private.apply_asset_upload(p_id uuid,p_token uuid,p_mime text,p_size bigint)
returns boolean language plpgsql security definer set search_path='' as $$
declare v public.asset_upload_intents; a public.assets; suffix text;
begin
  if not public.is_admin() then raise insufficient_privilege; end if;
  select * into v from public.asset_upload_intents where id=p_id and owner_admin_id=auth.uid() for update;
  if not found or p_token is null or v.claim_token is distinct from p_token then return false; end if;
  if v.state='applied' then return true; end if;
  if v.state<>'claimed' or v.claim_expires_at<=clock_timestamp() or p_size is distinct from v.size_bytes
    or (v.declared_mime<>'' and v.declared_mime is distinct from p_mime)
  then return false; end if;
  suffix:=case p_mime when 'image/jpeg' then '.jpg' when 'image/png' then '.png' when 'image/webp' then '.webp'
    when 'application/pdf' then '.pdf' when 'application/vnd.ms-powerpoint' then '.ppt'
    when 'application/vnd.openxmlformats-officedocument.presentationml.presentation' then '.pptx'
    when 'application/msword' then '.doc'
    when 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' then '.docx'
    when 'text/plain' then '.txt' end;
  if suffix is null or right(v.final_path,length(suffix))<>suffix then return false; end if;
  if not exists(select 1 from storage.objects where bucket_id='admin-assets' and name=v.final_path) then return false; end if;
  if v.previous_path is null then
    insert into public.assets(id,kind,mime,size_bytes,storage_path,bucket,alt,caption,title,is_public,owner_admin_id)
    values(v.asset_id,v.kind,p_mime,p_size,v.final_path,'admin-assets',v.alt,v.caption,v.title,true,auth.uid())
    returning * into a;
  else
    update public.assets set mime=p_mime,size_bytes=p_size,storage_path=v.final_path,width=null,height=null,
      alt=v.alt,caption=v.caption,title=v.title
    where id=v.asset_id and kind=v.kind and storage_path=v.previous_path and updated_at=v.previous_updated_at
    returning * into a;
    if not found then return false; end if;
  end if;
  update public.asset_upload_intents set state='applied',applied_asset=to_jsonb(a) where id=p_id;
  return true;
end;
$$;

create function private.retire_asset_upload(p_id uuid,p_token uuid)
returns boolean language plpgsql security definer set search_path='' as $$
declare v public.asset_upload_intents;
begin
  if not public.is_admin() then raise insufficient_privilege; end if;
  select * into v from public.asset_upload_intents where id=p_id for update;
  if not found or v.state='applied' then return false; end if;
  if v.state='receiving' and v.expires_at>clock_timestamp() and v.owner_admin_id is distinct from auth.uid() then return false; end if;
  if v.state='claimed' and v.claim_expires_at>clock_timestamp()
    and (v.owner_admin_id is distinct from auth.uid() or p_token is null or v.claim_token is distinct from p_token)
  then return false; end if;
  update public.asset_upload_intents set state='retired' where id=p_id;
  if not private.prepare_asset_object_cleanup(v.final_path) then raise check_violation; end if;
  return true;
end;
$$;

create function private.complete_asset_upload_cleanup(p_id uuid)
returns boolean language plpgsql security definer set search_path='' as $$
declare v public.asset_upload_intents;
begin
  if not public.is_admin() then raise insufficient_privilege; end if;
  select * into v from public.asset_upload_intents where id=p_id for update;
  if not found or v.state not in ('applied','retired') then return false; end if;
  if exists(select 1 from storage.objects where bucket_id='admin-quarantine' and name=v.quarantine_path) then return false; end if;
  if v.state='retired' then
    if exists(select 1 from storage.objects where bucket_id='admin-assets' and name=v.final_path) then return false; end if;
    if not private.complete_asset_object_cleanup(v.final_path) then return false; end if;
  elsif v.previous_path is not null then
    if exists(select 1 from storage.objects where bucket_id='admin-assets' and name=v.previous_path) then return false; end if;
    if not private.complete_asset_object_cleanup(v.previous_path) then return false; end if;
  end if;
  update public.asset_upload_intents set cleaned_at=coalesce(cleaned_at,now()) where id=p_id;
  return true;
end;
$$;

-- Coordinate the legacy pending-path cleanup with live intent transactions.
create or replace function private.prepare_asset_object_cleanup(p_storage_path text)
returns boolean language plpgsql security definer set search_path='' as $$
declare path_state text;
begin
  if not public.is_admin() then raise insufficient_privilege; end if;
  if exists(select 1 from public.asset_upload_intents where final_path=p_storage_path and state in ('receiving','claimed')) then return false; end if;
  select state into path_state from public.asset_object_lifecycle where storage_path=p_storage_path for update;
  if found then
    if path_state='active' then return false; end if;
    update public.asset_object_lifecycle set state='retired',retired_at=coalesce(retired_at,now()),expires_at=null,
      attempts=attempts+1,last_attempt_at=clock_timestamp() where storage_path=p_storage_path;
    return true;
  end if;
  if p_storage_path is null or p_storage_path !~
    '^(image|pdf|slide|document)/[0-9a-f-]{36}/[0-9a-f-]{36}\.(jpg|png|webp|pdf|ppt|pptx|doc|docx|txt)$'
    or split_part(p_storage_path,'/',2) !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
  then return false; end if;
  insert into public.asset_object_lifecycle(storage_path,asset_id,state,retired_at)
  values(p_storage_path,split_part(p_storage_path,'/',2)::uuid,'retired',now()) on conflict(storage_path) do nothing;
  select state into path_state from public.asset_object_lifecycle where storage_path=p_storage_path for update;
  if path_state<>'retired' then return false; end if;
  update public.asset_object_lifecycle set attempts=attempts+1,last_attempt_at=clock_timestamp() where storage_path=p_storage_path;
  return true;
end;
$$;
create or replace function private.retire_expired_asset_uploads()
returns integer language plpgsql security definer set search_path='' as $$
declare retired_count integer;
begin
  if not public.is_admin() then raise insufficient_privilege; end if;
  with expired as (
    select l.storage_path from public.asset_object_lifecycle l
    where l.state='pending' and l.expires_at<=now()
      and not exists(select 1 from public.asset_upload_intents i where i.final_path=l.storage_path and i.state in ('receiving','claimed'))
    order by l.expires_at,l.storage_path limit 10 for update skip locked
  )
  update public.asset_object_lifecycle l set state='retired',retired_at=now(),expires_at=null
  from expired where l.storage_path=expired.storage_path;
  get diagnostics retired_count=row_count;
  return retired_count;
end;
$$;

create function private.guard_quarantine_object()
returns trigger language plpgsql security definer set search_path='' as $$
declare allowed boolean;
begin
  if tg_op='UPDATE' then
    if old.bucket_id='admin-quarantine' or new.bucket_id='admin-quarantine' then raise insufficient_privilege; end if;
    return new;
  end if;
  if new.bucket_id<>'admin-quarantine' then return new; end if;
  select (state='receiving' and expires_at>clock_timestamp()) into allowed
  from public.asset_upload_intents where quarantine_path=new.name for share;
  if not found or allowed is distinct from true then raise insufficient_privilege; end if;
  return new;
end;
$$;
revoke all on function private.guard_quarantine_object() from public, anon, authenticated;
create trigger guard_admin_quarantine_object before insert or update on storage.objects
for each row execute function private.guard_quarantine_object();

create policy admin_quarantine_read on storage.objects for select to authenticated
using(bucket_id='admin-quarantine' and public.is_admin());
create policy admin_quarantine_insert on storage.objects for insert to authenticated
with check(bucket_id='admin-quarantine' and public.is_admin() and exists(
  select 1 from public.asset_upload_intents where quarantine_path=storage.objects.name and state='receiving' and expires_at>now()
));
create policy admin_quarantine_delete on storage.objects for delete to authenticated
using(bucket_id='admin-quarantine' and public.is_admin() and exists(
  select 1 from public.asset_upload_intents where quarantine_path=storage.objects.name and state in ('applied','retired')
));

create function public.begin_asset_upload(p_kind text,p_name text,p_mime text,p_size bigint,p_alt text,p_caption text,p_title text,p_asset_id uuid,p_request_key uuid)
returns setof public.asset_upload_intents language sql security invoker set search_path=''
as $$select * from private.begin_asset_upload(p_kind,p_name,p_mime,p_size,p_alt,p_caption,p_title,p_asset_id,p_request_key);$$;
create function public.claim_asset_upload(p_id uuid)
returns setof public.asset_upload_intents language sql security invoker set search_path=''
as $$select * from private.claim_asset_upload(p_id);$$;
create function public.apply_asset_upload(p_id uuid,p_token uuid,p_mime text,p_size bigint)
returns boolean language sql security invoker set search_path=''
as $$select private.apply_asset_upload(p_id,p_token,p_mime,p_size);$$;
create function public.retire_asset_upload(p_id uuid,p_token uuid default null)
returns boolean language sql security invoker set search_path=''
as $$select private.retire_asset_upload(p_id,p_token);$$;
create function public.complete_asset_upload_cleanup(p_id uuid)
returns boolean language sql security invoker set search_path=''
as $$select private.complete_asset_upload_cleanup(p_id);$$;

revoke all on function private.begin_asset_upload(text,text,text,bigint,text,text,text,uuid,uuid) from public,anon,authenticated;
revoke all on function private.claim_asset_upload(uuid) from public,anon,authenticated;
revoke all on function private.apply_asset_upload(uuid,uuid,text,bigint) from public,anon,authenticated;
revoke all on function private.retire_asset_upload(uuid,uuid) from public,anon,authenticated;
revoke all on function private.complete_asset_upload_cleanup(uuid) from public,anon,authenticated;
grant execute on function private.begin_asset_upload(text,text,text,bigint,text,text,text,uuid,uuid),
  private.claim_asset_upload(uuid),private.apply_asset_upload(uuid,uuid,text,bigint),
  private.retire_asset_upload(uuid,uuid),private.complete_asset_upload_cleanup(uuid) to authenticated;
revoke all on function public.begin_asset_upload(text,text,text,bigint,text,text,text,uuid,uuid) from public,anon,authenticated;
revoke all on function public.claim_asset_upload(uuid) from public,anon,authenticated;
revoke all on function public.apply_asset_upload(uuid,uuid,text,bigint) from public,anon,authenticated;
revoke all on function public.retire_asset_upload(uuid,uuid) from public,anon,authenticated;
revoke all on function public.complete_asset_upload_cleanup(uuid) from public,anon,authenticated;
grant execute on function public.begin_asset_upload(text,text,text,bigint,text,text,text,uuid,uuid),
  public.claim_asset_upload(uuid),public.apply_asset_upload(uuid,uuid,text,bigint),
  public.retire_asset_upload(uuid,uuid),public.complete_asset_upload_cleanup(uuid) to authenticated;

commit;
-- Forward-fix only on live projects: do not drop intent journals, path
-- tombstones or Storage guards while signed capabilities may still exist.
