-- Removing a watch from your shelf also removes your photo of it from Explore.
--
-- Until now, a photo taken while adding a watch was kept as a community photo
-- after the watch left the shelf, so Explore kept showing it. Worse, when the
-- last photo of a watch was deleted, refresh_watch_photo_count() fell back to
-- the existing community_photo_url — which was that same deleted photo.
--
-- This file:
--   1. lets people delete their own community photos (there was no policy),
--   2. deletes your community photos of a watch once no shelf item of yours
--      references it any more (any screen, any client), and the catalog
--      entry itself if you created it and nobody else uses it,
--   3. stops the catalog preview from pointing at a photo that is gone.
--
-- The image files themselves are removed by the app (best effort); SQL can't
-- delete Storage objects.
--
-- IMPORTANT: run this in the Supabase SQL editor after
-- community_photos_sync.sql and explore_newest_photo.sql; editing the file
-- does not change the live database. Idempotent: safe to run more than once.

-- 1. Owners may delete their own community photos.
drop policy if exists "delete own community photo" on community_photos;
create policy "delete own community photo" on community_photos
  for delete to authenticated using (user_id = auth.uid());

-- 2. Shelf removal cascades to that user's photos of the watch.
create or replace function public.remove_photos_with_shelf_item()
returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  -- Someone can own two of the same reference; keep the photos while any
  -- shelf item of theirs still points at this watch.
  if not exists (
    select 1 from collection_items
    where user_id = old.user_id and watch_id = old.watch_id
  ) then
    delete from community_photos
    where user_id = old.user_id and watch_id = old.watch_id;

    -- A user-added catalog entry disappears from Explore too once nobody
    -- has it on a shelf any more — whoever removed it last, not only its
    -- creator. The remover's own rating, review and wishlist entry don't
    -- keep it alive (they cascade away with it); anyone else's do, so
    -- other people's data never goes with it. Seed entries
    -- (submitted_by is null) always stay.
    delete from watch_catalog wc
    where wc.slug = old.watch_id
      and wc.submitted_by is not null
      and not exists (select 1 from collection_items where watch_id = wc.slug)
      and not exists (select 1 from wishlist_items where watch_id = wc.slug and user_id <> old.user_id)
      and not exists (select 1 from reviews where watch_id = wc.slug and user_id <> old.user_id)
      and not exists (select 1 from watch_ratings where watch_id = wc.slug and user_id <> old.user_id)
      and not exists (select 1 from community_photos where watch_id = wc.slug);
  end if;
  return old;
end;
$$;

drop trigger if exists collection_items_remove_photos on collection_items;
create trigger collection_items_remove_photos
  after delete on collection_items
  for each row execute function public.remove_photos_with_shelf_item();

-- 2b. Putting a watch on your shelf takes it off your wishlist — you can't
-- want a watch you already own.
create or replace function public.remove_wishlist_on_shelf_add()
returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  delete from wishlist_items
  where user_id = new.user_id and watch_id = new.watch_id;
  return new;
end;
$$;

drop trigger if exists collection_items_remove_wishlist on collection_items;
create trigger collection_items_remove_wishlist
  after insert on collection_items
  for each row execute function public.remove_wishlist_on_shelf_add();

-- 3. Preview = newest approved photo; if the photo that was the preview is
-- deleted (or un-approved) and none remain, clear it instead of keeping it.
create or replace function public.refresh_watch_photo_count()
returns trigger
language plpgsql security definer set search_path = public
as $$
declare
  w text;
begin
  w := coalesce(new.watch_id, old.watch_id);
  update watch_catalog set
    photo_count = (select count(*) from community_photos where watch_id = w and status = 'approved'),
    community_photo_url = coalesce(
      (select image_url from community_photos where watch_id = w and status = 'approved' order by uploaded_at desc limit 1),
      case
        when tg_op <> 'INSERT' and community_photo_url = old.image_url then null
        else community_photo_url
      end
    ),
    updated_at = now()
  where slug = w;
  return coalesce(new, old);
end;
$$;

-- One-time cleanup: photos whose owner no longer has the watch on their
-- shelf (left behind before this trigger existed). Deleting them fires the
-- function above, so each catalog preview recomputes.
delete from community_photos cp
where not exists (
  select 1 from collection_items ci
  where ci.user_id = cp.user_id and ci.watch_id = cp.watch_id
);

-- Verification
select tgname from pg_trigger
where tgrelid = 'collection_items'::regclass and not tgisinternal;
select polname from pg_policy where polrelid = 'community_photos'::regclass;
