begin;

-- Do not depend on Supabase's legacy automatic Data API grants. Normalize only
-- these application tables, including non-Data-API privileges such as TRUNCATE
-- (which bypasses RLS), then grant the minimum operations used by the app.
-- Existing RLS policies still enforce published reads and active-admin writes.
grant usage on schema public to anon, authenticated;

revoke all on table public.divisions, public.members, public.research,
  public.documentation, public.assets from public, anon, authenticated;

grant select on table public.divisions, public.members, public.research,
  public.documentation, public.assets to anon;

grant select, insert, update, delete on table public.divisions, public.members,
  public.research, public.documentation, public.assets to authenticated;

commit;

-- Rollback guidance: keep these additive grants when rolling back the app.
-- They support both old and new app versions without changing schema/data/RLS.
-- Do not restore default ALL grants or revoke SELECT/CRUD blindly on a live DB;
-- permission corrections require a reviewed forward migration.
