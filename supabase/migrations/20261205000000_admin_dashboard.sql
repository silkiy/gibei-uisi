-- Admin Dashboard Phase 1: one active admin; four sections; safe draft/published ordered content.
-- Contoh / data contoh — bukan konten resmi.
-- No events. No review. No service-role. No secrets. Reversible; no remote/production apply.

begin;

create extension if not exists pgcrypto;

create table if not exists public.admins (
  user_id uuid primary key references auth.users(id) on delete cascade,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  check (user_id is not null)
);

create unique index if not exists admins_one_active on public.admins ((1)) where is_active;

create table if not exists public.assets (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('image', 'pdf', 'slide', 'document')),
  mime text not null check (
    mime = lower(mime)
    and mime in (
      'image/jpeg',
      'image/png',
      'image/webp',
      'application/pdf',
      'application/vnd.ms-powerpoint',
      'application/vnd.openxmlformats-officedocument.presentationml.presentation',
      'application/msword',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'text/plain'
    )
  ),
  size_bytes bigint not null check (size_bytes > 0),
  storage_path text not null check (
    length(storage_path) <= 512
    and storage_path ~ '^[a-zA-Z0-9._/-]+$'
    and storage_path !~ '\.\.'
    and storage_path !~ '^/'
    and position(chr(92) in storage_path) = 0
    and storage_path !~ '://'
  ),
  bucket text not null check (bucket = 'admin-assets'),
  width integer check (width is null or width > 0),
  height integer check (height is null or height > 0),
  alt text not null default '' check (length(alt) <= 500),
  caption text check (caption is null or length(caption) <= 1000),
  title text check (title is null or length(title) <= 255),
  is_public boolean not null default false,
  owner_admin_id uuid references public.admins(user_id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.divisions (
  id varchar(120) primary key check (id <> '' and id ~ '^[a-zA-Z0-9][a-zA-Z0-9-]*$'),
  title varchar(160) not null check (length(trim(title)) > 0),
  description varchar(2000) not null check (length(trim(description)) > 0),
  icon varchar(80) not null check (
    icon in (
      'arrow', 'menu', 'close', 'book', 'chart', 'trophy', 'pen', 'wallet',
      'trend', 'search', 'badge', 'handshake', 'calendar', 'message', 'clock',
      'pin', 'users', 'building', 'school', 'bank', 'devices'
    )
  ),
  highlight boolean not null default false,
  status text not null default 'draft' check (status in ('draft', 'published')),
  sort_order integer not null default 0 check (sort_order >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  owner_admin_id uuid references public.admins(user_id) on delete set null
);

create table if not exists public.members (
  id varchar(120) primary key check (id <> '' and id ~ '^[a-zA-Z0-9][a-zA-Z0-9-]*$'),
  name varchar(255) not null check (length(trim(name)) > 0),
  role varchar(255) not null check (length(trim(role)) > 0),
  photo_asset_id uuid references public.assets(id) on delete restrict,
  status text not null default 'draft' check (status in ('draft', 'published')),
  sort_order integer not null default 0 check (sort_order >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  owner_admin_id uuid references public.admins(user_id) on delete set null
);

create table if not exists public.research (
  id varchar(120) primary key check (id <> '' and id ~ '^[a-zA-Z0-9][a-zA-Z0-9-]*$'),
  category varchar(120) not null check (length(trim(category)) > 0),
  date date not null,
  title varchar(500) not null check (length(trim(title)) > 0),
  description varchar(4000) not null check (length(trim(description)) > 0),
  author varchar(255) not null check (length(trim(author)) > 0),
  action_label varchar(120) not null check (length(trim(action_label)) > 0),
  link_url text check (link_url is null or link_url ~ '^https://[^[:space:]]+$'),
  file_asset_id uuid references public.assets(id) on delete restrict,
  cover_asset_id uuid references public.assets(id) on delete restrict,
  status text not null default 'draft' check (status in ('draft', 'published')),
  sort_order integer not null default 0 check (sort_order >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  owner_admin_id uuid references public.admins(user_id) on delete set null
);

create table if not exists public.documentation (
  id varchar(120) primary key check (id <> '' and id ~ '^[a-zA-Z0-9][a-zA-Z0-9-]*$'),
  image_asset_id uuid references public.assets(id) on delete restrict,
  image_path text check (
    image_path is null
    or (
      image_path !~ '\.\.'
      and (
        image_path ~ '^/images/[a-zA-Z0-9._/-]+$'
        or image_path ~ '^https://[^[:space:]]+$'
      )
    )
  ),
  alt varchar(500) not null check (length(alt) <= 500),
  caption varchar(1000) check (caption is null or length(caption) <= 1000),
  status text not null default 'draft' check (status in ('draft', 'published')),
  sort_order integer not null default 0 check (sort_order >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  owner_admin_id uuid references public.admins(user_id) on delete set null,
  check (image_asset_id is not null or image_path is not null)
);

create index if not exists assets_kind_idx on public.assets(kind);
create index if not exists divisions_status_order on public.divisions(status, sort_order, id);
create index if not exists members_status_order on public.members(status, sort_order, id);
create index if not exists research_status_order on public.research(status, sort_order, id);
create index if not exists documentation_status_order on public.documentation(status, sort_order, id);
create index if not exists members_photo_asset_idx on public.members(photo_asset_id);
create index if not exists research_file_asset_idx on public.research(file_asset_id);
create index if not exists research_cover_asset_idx on public.research(cover_asset_id);
create index if not exists documentation_image_asset_idx on public.documentation(image_asset_id);

-- Public rendering contract: published only; order by sort_order, id; safe projections are applied server-side.

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.admins
    where user_id = (select auth.uid())
      and is_active
  );
$$;

create or replace function public.set_updated_at()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger set_updated_at before update on public.assets
for each row execute function public.set_updated_at();
create trigger set_updated_at before update on public.divisions
for each row execute function public.set_updated_at();
create trigger set_updated_at before update on public.members
for each row execute function public.set_updated_at();
create trigger set_updated_at before update on public.research
for each row execute function public.set_updated_at();
create trigger set_updated_at before update on public.documentation
for each row execute function public.set_updated_at();

alter table public.admins enable row level security;
alter table public.assets enable row level security;
alter table public.divisions enable row level security;
alter table public.members enable row level security;
alter table public.research enable row level security;
alter table public.documentation enable row level security;

revoke all on function public.is_admin() from public;
grant execute on function public.is_admin() to anon, authenticated;

-- admins: verified active membership only; bootstrap outside this app; no public signup.
create policy admins_select_admin on public.admins
for select to authenticated
using (user_id = (select auth.uid()) and is_active);

-- assets: published safe asset + published referencing content, or active admin.
create policy assets_public_read on public.assets
for select to anon, authenticated
using (
  public.is_admin()
  or (
    is_public
    and (
      exists (
        select 1 from public.members member
        where member.status = 'published' and member.photo_asset_id = assets.id
      )
      or exists (
        select 1 from public.research research
        where research.status = 'published'
          and (research.file_asset_id = assets.id or research.cover_asset_id = assets.id)
      )
      or exists (
        select 1 from public.documentation documentation
        where documentation.status = 'published' and documentation.image_asset_id = assets.id
      )
    )
  )
);

create policy assets_admin_insert on public.assets for insert to authenticated with check (public.is_admin());
create policy assets_admin_update on public.assets for update to authenticated
using (public.is_admin()) with check (public.is_admin());
create policy assets_admin_delete on public.assets for delete to authenticated using (public.is_admin());

create policy divisions_public_read on public.divisions
for select to anon, authenticated using (status = 'published' or public.is_admin());
create policy divisions_admin_insert on public.divisions for insert to authenticated with check (public.is_admin());
create policy divisions_admin_update on public.divisions for update to authenticated
using (public.is_admin()) with check (public.is_admin());
create policy divisions_admin_delete on public.divisions for delete to authenticated using (public.is_admin());

create policy members_public_read on public.members
for select to anon, authenticated using (status = 'published' or public.is_admin());
create policy members_admin_insert on public.members for insert to authenticated with check (public.is_admin());
create policy members_admin_update on public.members for update to authenticated
using (public.is_admin()) with check (public.is_admin());
create policy members_admin_delete on public.members for delete to authenticated using (public.is_admin());

create policy research_public_read on public.research
for select to anon, authenticated using (status = 'published' or public.is_admin());
create policy research_admin_insert on public.research for insert to authenticated with check (public.is_admin());
create policy research_admin_update on public.research for update to authenticated
using (public.is_admin()) with check (public.is_admin());
create policy research_admin_delete on public.research for delete to authenticated using (public.is_admin());

create policy documentation_public_read on public.documentation
for select to anon, authenticated using (status = 'published' or public.is_admin());
create policy documentation_admin_insert on public.documentation for insert to authenticated with check (public.is_admin());
create policy documentation_admin_update on public.documentation for update to authenticated
using (public.is_admin()) with check (public.is_admin());
create policy documentation_admin_delete on public.documentation for delete to authenticated using (public.is_admin());

revoke all on public.admins from anon;
revoke all on public.admins from authenticated;
grant select on public.admins to authenticated;
revoke insert, update, delete on public.assets from anon;
revoke insert, update, delete on public.divisions from anon;
revoke insert, update, delete on public.members from anon;
revoke insert, update, delete on public.research from anon;
revoke insert, update, delete on public.documentation from anon;

-- Rerunnable safe seed. Existing admin-published rows are never overwritten. Contoh / data contoh — bukan konten resmi.
insert into public.divisions (id, title, description, icon, highlight, status, sort_order) values
  ('div-secretary', 'Secretary', 'Pengelolaan administrasi kelembagaan, persuratan resmi, dan dokumentasi tata kelola internal.', 'pen', false, 'published', 10),
  ('div-treasurer', 'Treasurer', 'Manajemen perbendaharaan, anggaran operasional kegiatan, dan akuntabilitas keuangan organisasi.', 'wallet', false, 'published', 20),
  ('div-strategy', 'Strategy', 'Penyusunan kurikulum kelas investasi terpadu, watchlist berkala, dan simulasi strategi portofolio.', 'trend', true, 'published', 30),
  ('div-research', 'Research', 'Kajian valuasi fundamental emiten, laporan Equity Snapshot, serta panduan riset ilmiah pasar modal.', 'search', false, 'published', 40),
  ('div-human-resource', 'Human Resource', 'Pelaksanaan rekrutmen terbuka, evaluasi performa, serta pengembangan kepemimpinan anggota.', 'badge', false, 'published', 50),
  ('div-partnership', 'Partnership', 'Membangun relasi kemitraan strategis dengan IDX, sekuritas anggota bursa, dan sponsor.', 'handshake', false, 'published', 60),
  ('div-event-organizer', 'Event Organizer', 'Perencanaan dan eksekusi seminar, workshop SPM, dan kompetisi pasar modal tingkat nasional.', 'calendar', false, 'published', 70),
  ('div-media-communication', 'Media Communication', 'Produksi infografis edukasi, publikasi media sosial, dan penyampaian informasi kepada publik.', 'message', false, 'published', 80)
on conflict (id) do nothing;

insert into public.members (id, name, role, photo_asset_id, status, sort_order) values
  ('mem-ketua-umum', 'Nama Ketua Umum', 'Ketua Umum', null, 'published', 10),
  ('mem-wakil-ketua', 'Nama Wakil Ketua', 'Wakil Ketua', null, 'published', 20),
  ('mem-sekretaris', 'Nama Sekretaris', 'Sekretaris', null, 'published', 30),
  ('mem-bendahara', 'Nama Bendahara', 'Bendahara', null, 'published', 40)
on conflict (id) do nothing;

insert into public.research (id, category, date, title, description, author, action_label, link_url, file_asset_id, cover_asset_id, status, sort_order) values
  (
    'res-1', 'Equity Snapshot', '2026-10-28',
    'Evaluasi Kinerja & Valuasi Fundamental Emiten Semen (IDX: SMGR)',
    'Analisis efisiensi biaya operasional, utilisasi kapasitas produksi terintegrasi di Jawa Timur, serta rasio valuasi PBV dan PER industri.',
    'Tim Divisi Riset', 'Baca Riset', null, null, null, 'published', 10
  ),
  (
    'res-2', 'Modul Pemula', '2026-10-24',
    'Mengenal Mekanisme Kliring KPEI dan Penyimpanan Aset KSEI',
    'Panduan dasar untuk investor pemula mengenai alur penyelesaian transaksi bursa T+2, keamanan rekening SID, dan struktur SRO pasar modal.',
    'Divisi Edukasi', 'Baca Modul', null, null, null, 'published', 20
  ),
  (
    'res-3', 'Metodologi', '2026-10-19',
    'Screening Saham Sektor Konsumer Berdasarkan ROE dan Operating Cashflow',
    'Kriteria kuantitatif menyaring emiten Consumer Non-Cyclical berkinerja defensif dengan daya tahan harga dan struktur modal yang sehat.',
    'FEB UISI Research', 'Unduh PDF', null, null, null, 'published', 30
  )
on conflict (id) do nothing;

insert into public.documentation (id, image_asset_id, image_path, alt, caption, status, sort_order) values
  (
    'doc-1', null, '/images/hero-community-v3.png',
    'Dokumentasi kegiatan komunitas GIBEI', null, 'published', 10
  ),
  (
    'doc-2', null, '/images/hero-learning-v2.png',
    'Dokumentasi pembelajaran literasi pasar modal GIBEI', null, 'published', 20
  )
on conflict (id) do nothing;

commit;

/* REVERSIBLE ROLLBACK (apply only in isolated test DB; never on production):
   Triggers are dropped with their tables. Dependents are dropped first.
   `assets_public_read` on assets references members/research/documentation; drop policy first.
   drop policy if exists assets_public_read on public.assets;
   drop table if exists public.documentation;
   drop table if exists public.research;
   drop table if exists public.members;
   drop table if exists public.divisions;
   drop table if exists public.assets;
   drop table if exists public.admins;
   drop function if exists public.is_admin();
   drop function if exists public.set_updated_at();
   Contoh / data contoh — bukan konten resmi.
*/
