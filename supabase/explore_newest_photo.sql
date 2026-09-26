-- Explore previews show a watch's NEWEST community photo. Idempotent — safe
-- to run more than once. Run after community_photos_sync.sql.
--
-- Previously watch_catalog.community_photo_url was coalesce()'d, so it froze
-- on the very first photo ever submitted. Each user's shelf keeps showing
-- their own photo (collection item photos / cover); only the shared catalog
-- preview follows the latest upload. Falls back to the existing URL when a
-- watch has no approved community photos (e.g. seeded catalog images).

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
      community_photo_url
    ),
    updated_at = now()
  where slug = w;
  return coalesce(new, old);
end;
$$;

-- Backfill every watch to its newest approved photo.
update watch_catalog wc set
  community_photo_url = coalesce(
    (select cp.image_url from community_photos cp where cp.watch_id = wc.slug and cp.status = 'approved' order by cp.uploaded_at desc limit 1),
    wc.community_photo_url
  );
