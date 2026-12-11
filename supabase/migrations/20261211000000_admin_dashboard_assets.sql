begin;

-- Private object storage; serving only through verified app route + signed short-lived URLs.
insert into storage.buckets (id, name, public)
values ('admin-assets', 'admin-assets', false)
on conflict (id) do update set public = false;

-- No anonymous/non-admin object access. No public raw directory. No service-role client.
drop policy if exists admin_assets_storage_admin_all on storage.objects;
create policy admin_assets_storage_admin_all
on storage.objects
for all
to authenticated
using (bucket_id = 'admin-assets' and public.is_admin())
with check (bucket_id = 'admin-assets' and public.is_admin());

drop policy if exists admin_assets_storage_public_read on storage.objects;
create policy admin_assets_storage_public_read
on storage.objects
for select
to anon, authenticated
using (
  bucket_id = 'admin-assets'
  and exists (
    select 1
    from public.assets a
    where a.storage_path = storage.objects.name
      and a.bucket = 'admin-assets'
      and a.is_public
      and (
        exists (
          select 1 from public.members m
          where m.status = 'published' and m.photo_asset_id = a.id
        )
        or exists (
          select 1 from public.research r
          where r.status = 'published'
            and (r.file_asset_id = a.id or r.cover_asset_id = a.id)
        )
        or exists (
          select 1 from public.documentation d
          where d.status = 'published' and d.image_asset_id = a.id
        )
      )
  )
);

commit;

/* REVERSIBLE ROLLBACK (isolated test DB only; never production):
   drop policy if exists admin_assets_storage_public_read on storage.objects;
   drop policy if exists admin_assets_storage_admin_all on storage.objects;
   delete from storage.objects where bucket_id = 'admin-assets'; -- only if explicitly safe
   delete from storage.buckets where id = 'admin-assets';       -- only if explicitly safe + no files
   P1 assets + P1 policy `assets_public_read` remain.
*/
