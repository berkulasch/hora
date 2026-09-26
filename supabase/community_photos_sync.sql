-- Wires community_photos up as the real, live source of truth for a watch's
-- Community Photos gallery and count. Idempotent — safe to run more than once.
--
-- Today, submitCommunityPhoto() inserts with status='pending' and nothing
-- ever flips it to 'approved' (no admin tool exists), so every submitted
-- photo sits invisible forever, and watch_catalog.photo_count/
-- community_photo_url are never recomputed from actual community_photos rows
-- at all. This fixes both, plus adds the dedup index the app relies on to
-- make repeated-tap photo submissions a no-op instead of a duplicate row.

-- 1. Dedup: the same user submitting the same image for the same watch twice
-- (e.g. a double-tap) must never create two rows.
create unique index if not exists community_photos_user_watch_image_uidx
  on community_photos (user_id, watch_id, image_url);

-- 2. Auto-approve on insert — sharing a photo via Add-by-Photo is a
-- deliberate, explicit action, not an open contribution queue awaiting
-- moderation.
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

-- The insert policy's with-check runs against the row AFTER the BEFORE
-- trigger above has already set status='approved', so the old
-- "status = 'pending'" check would now always fail. Replace it with an
-- ownership-only check.
drop policy if exists "submit community photo as self" on community_photos;
create policy "submit community photo as self" on community_photos
  for insert to authenticated with check (user_id = auth.uid());

-- 3. Keep watch_catalog.photo_count / community_photo_url in sync with
-- approved community_photos rows going forward.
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
    -- Newest photo wins (see explore_newest_photo.sql).
    community_photo_url = coalesce(
      (select image_url from community_photos where watch_id = w and status = 'approved' order by uploaded_at desc limit 1),
      community_photo_url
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

-- 4. Realtime + correct DELETE-event replication, so Watch Detail's gallery
-- updates live for every viewer without a manual refresh or app restart.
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

-- 5. One-time backfill: anything already sitting in 'pending' limbo becomes
-- visible now that there's no separate moderation step (leaves 'rejected'
-- rows alone), and every catalog row's counters catch up to reality.
update community_photos set status = 'approved' where status = 'pending';

update watch_catalog wc set
  photo_count = (select count(*) from community_photos cp where cp.watch_id = wc.slug and cp.status = 'approved'),
  community_photo_url = coalesce(
    (select cp.image_url from community_photos cp where cp.watch_id = wc.slug and cp.status = 'approved' order by cp.uploaded_at desc limit 1),
    wc.community_photo_url
  );

-- Verification
select indexname from pg_indexes where tablename = 'community_photos';
select tgname from pg_trigger where tgrelid = 'community_photos'::regclass and not tgisinternal;
select slug, photo_count, community_photo_url from watch_catalog where photo_count > 0 limit 20;
