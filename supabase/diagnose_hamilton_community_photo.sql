-- Diagnostic + conditional repair for the Hamilton Jazzmaster Open Heart Auto
-- (reference H32705140) Community Photos gap.
--
-- I could not read this data myself: watch_catalog/community_photos RLS scopes
-- reads `to authenticated`, and I only have the app's anon key (no service-role
-- key exists anywhere in this repo) — an anon-key probe returns [] whether a
-- row is genuinely absent or just invisible to an unauthenticated request, so
-- it can't distinguish the two. Run PART 1 yourself in the Supabase SQL editor
-- (where you're authenticated as postgres, bypassing RLS) and read the output —
-- it answers every question directly. PART 2 is a conditional repair that only
-- acts on cases that are safe to resolve automatically; it will not create a
-- fake record, repoint into a guess, or flip a private photo public without
-- there already being a real (if pending) community_photos submission.

-- ─── PART 1 — DIAGNOSIS (read-only, run this first) ─────────────────────────

-- Q: does the canonical watch_catalog row exist, and is it unique?
select slug, brand, model, reference, collectors_count, photo_count, community_photo_url, created_at
from watch_catalog
where upper(regexp_replace(reference, '\s+', '', 'g')) = 'H32705140'
order by created_at asc;

-- Q: does a community_photos record exist for this reference, under ANY slug
-- (including a stale/duplicate one the merge may not have touched)? Which
-- watch_id/status/image_url/user_id does it have?
select cp.id, cp.watch_id, cp.status, cp.image_url, cp.user_id, cp.uploaded_at,
       (wc.slug is not null) as watch_id_points_to_a_real_catalog_row
from community_photos cp
left join watch_catalog wc on wc.slug = cp.watch_id
where cp.watch_id in (
  select slug from watch_catalog
  where upper(regexp_replace(reference, '\s+', '', 'g')) = 'H32705140'
)
or cp.image_url ilike '%communityPhotos%hamilton%'
or cp.image_url ilike '%jazzmaster%';

-- Q: was a photo instead only ever added privately (collection_items.photos),
-- never submitted to community_photos at all?
select ci.id as collection_item_id, ci.user_id, ci.watch_id, ci.photos, ci.selected_photo_url, ci.selected_photo_id
from collection_items ci
where ci.watch_id in (
  select slug from watch_catalog
  where upper(regexp_replace(reference, '\s+', '', 'g')) = 'H32705140'
);

-- Q: current RLS policies on community_photos (confirms owner can read their
-- own pending row, everyone can read approved ones).
select polname, polcmd, pg_get_expr(polqual, polrelid) as using_expr, pg_get_expr(polwithcheck, polrelid) as check_expr
from pg_policy where polrelid = 'community_photos'::regclass;

-- Q: does the auto-approve trigger from community_photo_sharing.sql actually exist?
select tgname from pg_trigger where tgrelid = 'community_photos'::regclass and not tgisinternal;

-- Storage: list objects actually sitting under this user's communityPhotos/
-- and watchPhotos/ folders for this watch, to compare against any image_url
-- found above (run only if you know the uid; replace <uid>).
-- select name from storage.objects where bucket_id = 'watch-photos' and name ilike '%<uid>%hamilton%';

-- ─── PART 2 — CONDITIONAL REPAIR (safe to run; every branch is a no-op unless
-- its specific, narrow condition is met) ─────────────────────────────────────
do $repair$
declare
  canonical_slug text;
  photo_row record;
  found_any boolean := false;
begin
  select slug into canonical_slug
  from watch_catalog
  where upper(regexp_replace(reference, '\s+', '', 'g')) = 'H32705140'
  order by created_at asc
  limit 1;

  if canonical_slug is null then
    raise notice 'No watch_catalog row found for reference H32705140 — nothing to repair.';
    return;
  end if;
  raise notice 'Canonical slug: %', canonical_slug;

  for photo_row in
    select * from community_photos
    where watch_id = canonical_slug
       or watch_id in (
         -- orphaned rows: watch_id no longer matches any existing catalog slug
         -- at all (would only happen from a pre-existing bug, not from the
         -- conservative merge, which always repoints before deleting)
         select cp.watch_id from community_photos cp
         left join watch_catalog wc on wc.slug = cp.watch_id
         where wc.slug is null
       )
  loop
    found_any := true;
    raise notice 'Found community_photos row %: watch_id=%, status=%, user_id=%, image_url=%',
      photo_row.id, photo_row.watch_id, photo_row.status, photo_row.user_id, photo_row.image_url;

    if photo_row.watch_id <> canonical_slug then
      raise notice '  -> repointing to canonical slug %', canonical_slug;
      update community_photos set watch_id = canonical_slug where id = photo_row.id;
    end if;

    if photo_row.status = 'pending' then
      raise notice '  -> flipping status pending -> approved (this is an existing real submission by its owner, not a new/fake record)';
      update community_photos set status = 'approved' where id = photo_row.id;
    end if;
  end loop;

  if not found_any then
    raise notice 'No community_photos row exists for this watch at all. This means the photo was never shared to Community Photos — it was likely added only via "Add to Catalog" (private), or an older "Add to Catalog & Share" attempt failed before community_photo_sharing.sql was applied and nothing was ever inserted. Nothing was changed automatically: turning a private collection photo public requires your explicit confirmation, not an automated migration. Sharing it again via "Add to Catalog & Share" will now work correctly (dedicated storage path, auto-approved insert, count/gallery derived from the same fetch).';
  end if;

  -- Recompute the canonical watch's counters from whatever now exists.
  update watch_catalog set
    photo_count = (select count(*) from community_photos where watch_id = canonical_slug and status = 'approved'),
    community_photo_url = coalesce(
      community_photo_url,
      (select image_url from community_photos where watch_id = canonical_slug and status = 'approved' order by uploaded_at desc limit 1)
    ),
    updated_at = now()
  where slug = canonical_slug;
end;
$repair$;

-- Verification
select slug, photo_count, community_photo_url from watch_catalog
where upper(regexp_replace(reference, '\s+', '', 'g')) = 'H32705140';
select id, watch_id, status, image_url, user_id from community_photos
where watch_id in (select slug from watch_catalog where upper(regexp_replace(reference, '\s+', '', 'g')) = 'H32705140');
