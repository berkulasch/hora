-- Add-by-Photo result screen restore + Community Photos sharing/count fix.
--
-- What this does:
--  1. Adds collection_items.selected_photo_url — lets a user pick a community
--     photo as their personal display image without touching the catalog record.
--  2. Makes "Add to Catalog & Share" actually publish to community_photos and
--     increase watch_catalog.photo_count: previously the insert policy required
--     status='pending' and nothing ever flipped it to 'approved', so shared
--     photos were silently invisible forever and the count never moved.
--  3. Prevents the same photo being submitted twice for the same watch.
--  4. Backfills existing data so already-submitted photos and counts catch up.

alter table collection_items add column if not exists selected_photo_url text;
-- Stable community_photos.id backing selected_photo_url — lets the app verify
-- the selection is still valid/approved without relying on URL string equality.
alter table collection_items add column if not exists selected_photo_id text;

-- Prevent duplicate photo submissions going forward.
create unique index if not exists community_photos_user_watch_image_uidx
  on community_photos (user_id, watch_id, image_url);

-- Auto-approve on insert — sharing is a deliberate, explicit action, not an
-- open contribution queue awaiting moderation.
create or replace function public.approve_community_photo()
returns trigger
language plpgsql
as $$
begin
  new.status := 'approved';
  return new;
end;
$$;

drop trigger if exists community_photos_auto_approve on community_photos;
create trigger community_photos_auto_approve
  before insert on community_photos
  for each row execute function public.approve_community_photo();

-- The old insert policy required status='pending', which the trigger above
-- would now contradict (RLS checks the row as it exists after BEFORE triggers
-- run) — replace it so only ownership is required.
drop policy if exists "submit community photo as self" on community_photos;
create policy "submit community photo as self" on community_photos
  for insert to authenticated with check (user_id = auth.uid());

-- Keep watch_catalog.photo_count / community_photo_url in sync with approved photos.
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
      community_photo_url,
      (select image_url from community_photos where watch_id = w and status = 'approved' order by uploaded_at desc limit 1)
    ),
    updated_at = now()
  where slug = w;
  return coalesce(new, old);
end;
$$;

drop trigger if exists community_photos_counts on community_photos;
create trigger community_photos_counts
  after insert or update or delete on community_photos
  for each row execute function public.refresh_watch_photo_count();

-- DELETE events need full-row replication for any future user_id-filtered
-- realtime subscription on this table to ever match (same fix already applied
-- to collection_items/wishlist_items).
alter table community_photos replica identity full;

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (
       select 1 from pg_publication_tables
       where pubname = 'supabase_realtime' and tablename = 'community_photos'
     )
  then
    alter publication supabase_realtime add table community_photos;
  end if;
end $$;

-- Backfill: any photo already sitting in 'pending' limbo becomes visible now
-- that there's no separate moderation step (leaves 'rejected' rows alone).
update community_photos set status = 'approved' where status = 'pending';

-- Recompute every catalog row's photo_count/community_photo_url once, since
-- historical rows predate the trigger above.
update watch_catalog wc set
  photo_count = (select count(*) from community_photos cp where cp.watch_id = wc.slug and cp.status = 'approved'),
  community_photo_url = coalesce(
    wc.community_photo_url,
    (select cp.image_url from community_photos cp where cp.watch_id = wc.slug and cp.status = 'approved' order by cp.uploaded_at desc limit 1)
  );

-- Verification
select column_name from information_schema.columns where table_name = 'collection_items' and column_name in ('selected_photo_url', 'selected_photo_id');
select indexname from pg_indexes where tablename = 'community_photos';
select tgname from pg_trigger where tgrelid = 'community_photos'::regclass and not tgisinternal;
select slug, photo_count, community_photo_url from watch_catalog where photo_count > 0 limit 20;
