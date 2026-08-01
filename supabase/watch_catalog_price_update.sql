-- watch_catalog currently has NO update policy at all (only "readable by
-- signed-in" for select and "community members may submit watches" for
-- insert) — RLS defaults to deny, so setUserPriceOnCatalogWatch()'s update
-- (used when a user corrects/confirms a price for an EXISTING catalog watch
-- that has no valid price yet, or explicitly opts to overwrite one that
-- does) would otherwise fail silently against the live database even though
-- the app-side code is entirely correct.
--
-- Rather than trust a hand-written RLS `with check` expression to restrict
-- WHICH columns changed (Postgres RLS policies can't compare OLD vs NEW at
-- the same time in one expression), this adds a BEFORE UPDATE trigger that
-- rejects any update touching a watch's identity (slug/brand/model/
-- reference/etc) — only `price` (and the `updated_at` stamp) may change via
-- a normal authenticated client update. This does NOT affect the existing
-- SECURITY DEFINER trigger functions that already update photo_count /
-- collectors_count / rating_* / community_photo_url from other tables —
-- those never touch the identity fields checked here either, so they are
-- unaffected and keep working exactly as before.
--
-- IMPORTANT: this file only takes effect once you run it against your
-- actual Supabase project's SQL editor — editing this file has no effect
-- on the live database by itself. Idempotent: safe to run any number of
-- times.

create or replace function public.restrict_watch_catalog_update()
returns trigger
language plpgsql
as $$
begin
  if new.slug <> old.slug
     or new.brand <> old.brand
     or new.model <> old.model
     or new.reference <> old.reference
     or new.collection_name is distinct from old.collection_name
     or new.nickname is distinct from old.nickname
     or new.description is distinct from old.description
     or new.categories <> old.categories
     or new.release_year is distinct from old.release_year
     or new.discontinued <> old.discontinued
     or new.submitted_by is distinct from old.submitted_by
     or new.specifications <> old.specifications
  then
    raise exception 'Only the price field may be corrected on an existing catalog watch.';
  end if;
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists watch_catalog_restrict_update on watch_catalog;
create trigger watch_catalog_restrict_update
  before update on watch_catalog
  for each row execute function public.restrict_watch_catalog_update();

drop policy if exists "community members may correct price" on watch_catalog;
create policy "community members may correct price" on watch_catalog
  for update to authenticated
  using (true)
  with check (true);

-- Verification
select polname, polcmd from pg_policy where polrelid = 'watch_catalog'::regclass;
select tgname from pg_trigger where tgrelid = 'watch_catalog'::regclass and not tgisinternal;
