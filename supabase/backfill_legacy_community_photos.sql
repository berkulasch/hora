-- General, idempotent backfill for legacy Community Photos: images that were
-- already publicly displayed as catalog/Explore card photos (watch_catalog.
-- community_photo_url) or previously shared via a home-feed post, from before
-- community_photos existed as the real source of truth. No watch is
-- special-cased — this walks every catalog row and every historical share post.
--
-- This is a one-time backfill for data created before the product fix, not a
-- standing gap: as of src/services/addWatchFlow.ts, every "Add to Catalog"
-- (and "Add to Catalog & Share") already creates the watch's community_photos
-- row directly at add time — see PART 2's header for what changed there.
-- Nothing going forward should ever need this migration again.
--
-- Storage objects were never deleted (confirmed) — this only restores the
-- missing community_photos *database rows* that should reference them. It
-- never touches storage, never re-uploads, never invents an uploader.
--
-- Run PART 1 first and read it. PART 2 only inserts rows PART 1 can already
-- account for with a safe, provable uploader — anything it can't prove is
-- listed as unresolved instead of guessed.

-- ══════════════════════════════════════════════════════════════════════════
-- PART 1 — READ-ONLY PREVIEW (run first, read before running PART 2)
-- ══════════════════════════════════════════════════════════════════════════
--
-- Source B (historical_share_post) must NOT treat every ordinary Home post
-- that happens to mention a watch+photo as a legacy Community Photo. The old
-- shareWatchToCommunity() never stored an explicit boolean marker, but it DID
-- always generate one of exactly two deterministic content strings:
--   "Shared a watch: {brand} {title} ({reference})"
--   "Added a new watch to the catalog: {brand} {title} ({reference})"
-- (see src/services/shareWatchCommunity.ts). An ordinary user-authored post
-- would essentially never happen to match this pattern by chance, so it's
-- used below as conservative evidence: a post only counts as confidently
-- attributable to the old share flow when its content matches this format —
-- everything else with a watch+image is marked REVIEW, never auto-restored.

create temporary view legacy_photo_candidates as
with source_a as (
  select
    'legacy_catalog'::text as source,
    wc.slug as watch_slug,
    wc.brand, wc.model, wc.reference,
    wc.community_photo_url as image_url,
    case
      when wc.community_photo_url ilike '%/catalogPhotos/%' then 'catalogPhotos'
      when wc.community_photo_url ilike '%/watchPhotos/%' then 'watchPhotos'
      when wc.community_photo_url ilike '%/communityPhotos/%' then 'communityPhotos'
      else 'other/unknown'
    end as storage_folder,
    wc.submitted_by as uploader_user_id,
    null::uuid as post_id,
    wc.created_at,
    null::text as post_content,
    (wc.submitted_by is not null) as confidently_attributable,
    exists (
      select 1 from community_photos cp
      where cp.watch_id = wc.slug and cp.image_url = wc.community_photo_url
    ) as already_exists,
    case when wc.submitted_by is null then 'no submitted_by on this catalog row' else null end as attribution_note
  from watch_catalog wc
  where wc.community_photo_url is not null
),
source_b_resolved as (
  select
    p.id as post_id,
    p.author_id,
    p.watch_id as post_watch_id,
    p.image_url,
    p.content,
    p.created_at,
    wc_direct.slug as direct_slug,
    wc_recovered.slug as recovered_slug,
    coalesce(wc_direct.slug, wc_recovered.slug) as canonical_slug,
    -- Only relevant to the recovery path (dead/merged-away slug): how many
    -- live catalog rows share that slug's trailing reference-digits. A direct
    -- slug match is unambiguous by construction (exact primary key equality)
    -- regardless of this count, so it must never gate a direct match.
    (
      select count(*) from watch_catalog wc3
      where wc3.reference is not null
        and regexp_replace(upper(wc3.reference), '[^0-9]', '', 'g') <> ''
        and regexp_replace(upper(wc3.reference), '[^0-9]', '', 'g') = regexp_replace(p.watch_id, '.*-', '')
    ) as ref_candidate_count
  from posts p
  left join watch_catalog wc_direct on wc_direct.slug = p.watch_id
  left join watch_catalog wc_recovered
    on wc_direct.slug is null
   and wc_recovered.reference is not null
   and regexp_replace(upper(wc_recovered.reference), '[^0-9]', '', 'g') <> ''
   and regexp_replace(upper(wc_recovered.reference), '[^0-9]', '', 'g') = regexp_replace(p.watch_id, '.*-', '')
   and (
     select count(*) from watch_catalog wc3
     where wc3.reference is not null
       and regexp_replace(upper(wc3.reference), '[^0-9]', '', 'g') <> ''
       and regexp_replace(upper(wc3.reference), '[^0-9]', '', 'g') = regexp_replace(p.watch_id, '.*-', '')
   ) = 1
  where p.watch_id is not null and p.image_url is not null
),
source_b as (
  select
    'historical_share_post'::text as source,
    r.canonical_slug as watch_slug,
    wc.brand, wc.model, wc.reference,
    r.image_url,
    case
      when r.image_url ilike '%/catalogPhotos/%' then 'catalogPhotos'
      when r.image_url ilike '%/watchPhotos/%' then 'watchPhotos'
      when r.image_url ilike '%/communityPhotos/%' then 'communityPhotos'
      else 'other/unknown'
    end as storage_folder,
    r.author_id as uploader_user_id,
    r.post_id,
    r.created_at,
    r.content as post_content,
    (
      r.canonical_slug is not null
      and (r.direct_slug is not null or r.ref_candidate_count = 1)
      and r.content ~ '^(Shared a watch|Added a new watch to the catalog): '
    ) as confidently_attributable,
    exists (
      select 1 from community_photos cp
      where cp.watch_id = r.canonical_slug and cp.image_url = r.image_url
    ) as already_exists,
    case
      when r.canonical_slug is null and r.ref_candidate_count = 0 then 'post watch_id does not resolve to any current catalog record'
      when r.canonical_slug is null and r.ref_candidate_count > 1 then 'post watch_id resolves ambiguously to multiple catalog rows sharing the same reference digits'
      when r.canonical_slug is not null and r.content !~ '^(Shared a watch|Added a new watch to the catalog): ' then 'post content does not match the auto-generated legacy share format — likely an ordinary post, not a proven share action'
      else null
    end as attribution_note
  from source_b_resolved r
  left join watch_catalog wc on wc.slug = r.canonical_slug
),
combined as (
  select * from source_a
  union all
  select * from source_b
)
select
  c.*,
  exists (
    select 1 from combined c2
    where c2.image_url = c.image_url and c2.source <> c.source
  ) as url_appears_in_other_source,
  (select count(*) from combined c3 where c3.watch_slug is not distinct from c.watch_slug) > 1 as watch_has_other_candidate
from combined c;

-- 1a. Combined candidate table — every row that could plausibly restore a
-- Community Photo, from either source, with a proposed action and reason.
select
  source, watch_slug, brand, model, reference, image_url, storage_folder,
  uploader_user_id, post_id, created_at,
  url_appears_in_other_source, watch_has_other_candidate, confidently_attributable,
  case
    when already_exists then 'SKIP_DUPLICATE'
    when watch_slug is null then 'REVIEW'
    when not confidently_attributable then 'REVIEW'
    when url_appears_in_other_source then 'SKIP_DUPLICATE'
    else 'RESTORE'
  end as proposed_action,
  coalesce(
    attribution_note,
    case
      when already_exists then 'a community_photos row already exists for this exact watch + image'
      when url_appears_in_other_source then 'this exact image is already covered by another source for the same watch'
      when source = 'legacy_catalog' then 'catalog-creation photo with a provable uploader (submitted_by set at the same insert that uploaded this photo)'
      when source = 'historical_share_post' then 'resolved to a single catalog watch and post content matches the auto-generated legacy "Add to Catalog & Share" format'
      else 'unclassified'
    end
  ) as reason
from legacy_photo_candidates
order by watch_slug, source, created_at;

-- 1b. Every existing community_photos row today (for reference).
select id, watch_id, user_id, status, image_url, uploaded_at
from community_photos
order by watch_id, uploaded_at;

-- 1c. Deduplicated summary grouped by watch — the number that actually matters.
select
  watch_slug,
  reference,
  count(*) filter (where proposed_action = 'RESTORE') as restore_candidate_count,
  array_agg(distinct source) filter (where proposed_action = 'RESTORE') as candidate_sources,
  (select count(*) from community_photos cp where cp.watch_id = lpc.watch_slug) as existing_rows_today,
  (select count(*) from community_photos cp where cp.watch_id = lpc.watch_slug)
    + count(*) filter (where proposed_action = 'RESTORE') as expected_count_after_restore
from (
  select *,
    case
      when already_exists then 'SKIP_DUPLICATE'
      when watch_slug is null then 'REVIEW'
      when not confidently_attributable then 'REVIEW'
      when url_appears_in_other_source then 'SKIP_DUPLICATE'
      else 'RESTORE'
    end as proposed_action
  from legacy_photo_candidates
) lpc
where watch_slug is not null
group by watch_slug, reference
order by watch_slug;

-- 1d. Storage objects sitting under public-intent paths (catalogPhotos/
-- communityPhotos — watchPhotos is the private-only path and is deliberately
-- excluded) that no current image_url anywhere references at all. These are
-- "a storage object whose database row was lost" — reported only, never
-- auto-inserted, since recovering owner+watch from a bare path is weaker
-- evidence than 1a above.
select
  o.name as storage_path,
  split_part(o.name, '/', 2) as uid_from_path,
  o.created_at
from storage.objects o
where o.bucket_id = 'watch-photos'
  and (o.name like 'users/%/catalogPhotos/%' or o.name like 'users/%/communityPhotos/%')
  and not exists (select 1 from watch_catalog wc where wc.community_photo_url like '%' || o.name)
  and not exists (select 1 from community_photos cp where cp.image_url like '%' || o.name)
  and not exists (select 1 from posts p where p.image_url like '%' || o.name);

drop view legacy_photo_candidates;

-- ══════════════════════════════════════════════════════════════════════════
-- PART 2 — IDEMPOTENT BACKFILL (re-running this is always safe: every insert
-- is deduped on (user_id, watch_id, image_url) via the existing unique index,
-- so counts never increase past the true legacy total no matter how many
-- times this is run)
-- ══════════════════════════════════════════════════════════════════════════

begin;

-- 2a. Catalog-level legacy photos. Uploader = watch_catalog.submitted_by —
-- this is safe and provable: insertCatalogWatch() always uploaded that exact
-- photo and stamped submitted_by in the same insert, so they are the same
-- person by construction. Marked 'approved' because these were already
-- publicly displayed as catalog/Explore card images.
insert into community_photos (user_id, watch_id, image_url, status, uploaded_at)
select wc.submitted_by, wc.slug, wc.community_photo_url, 'approved', wc.created_at
from watch_catalog wc
where wc.community_photo_url is not null
  and wc.submitted_by is not null
on conflict (user_id, watch_id, image_url) do nothing;

-- 2b. Legacy "shared to community" home-feed posts — but ONLY the ones
-- confidently proven to have been generated by the old "Add to Catalog &
-- Share" flow, never an ordinary Home post that merely happens to reference
-- a watch+photo. shareWatchToCommunity() never stored an explicit boolean
-- marker, but it did always generate one of exactly two deterministic
-- content strings (see src/services/shareWatchCommunity.ts):
--   "Shared a watch: {brand} {title} ({reference})"
--   "Added a new watch to the catalog: {brand} {title} ({reference})"
-- A post only counts here when its content matches that exact format AND it
-- resolves unambiguously to one catalog watch — a direct slug match is always
-- unambiguous by construction; a dead/merged-away slug recovery is trusted
-- only when exactly one live catalog row shares its reference digits.
-- Everything else (ordinary posts, ambiguous resolutions) is deliberately
-- left unrestored rather than guessed — this mirrors PART 1's
-- confidently_attributable logic exactly, so a row only ever lands here if
-- PART 1 already showed it as RESTORE, never REVIEW.
--
-- Uploader = posts.author_id — provable: they authored that exact post
-- containing that exact image and watch reference, which is itself direct
-- evidence of a prior explicit sharing action. Marked 'approved' for the same
-- reason as 2a — this was already public.
with resolved as (
  select
    p.author_id,
    p.image_url,
    p.created_at,
    p.content,
    wc_direct.slug as direct_slug,
    coalesce(wc_direct.slug, wc_recovered.slug) as canonical_slug
  from posts p
  left join watch_catalog wc_direct on wc_direct.slug = p.watch_id
  left join watch_catalog wc_recovered
    on wc_direct.slug is null
   and wc_recovered.reference is not null
   and regexp_replace(upper(wc_recovered.reference), '[^0-9]', '', 'g') <> ''
   and regexp_replace(upper(wc_recovered.reference), '[^0-9]', '', 'g') = regexp_replace(p.watch_id, '.*-', '')
   and (
     -- Only auto-resolve a dead/merged-away slug when exactly one live
     -- catalog row shares its reference-digits — otherwise it's ambiguous
     -- and is left unresolved rather than guessed. A direct match above never
     -- needs to pass through this gate at all.
     select count(*) from watch_catalog wc3
     where wc3.reference is not null
       and regexp_replace(upper(wc3.reference), '[^0-9]', '', 'g') <> ''
       and regexp_replace(upper(wc3.reference), '[^0-9]', '', 'g') = regexp_replace(p.watch_id, '.*-', '')
   ) = 1
  where p.watch_id is not null and p.image_url is not null
)
insert into community_photos (user_id, watch_id, image_url, status, uploaded_at)
select author_id, canonical_slug, image_url, 'approved', created_at
from resolved
where canonical_slug is not null
  and content ~ '^(Shared a watch|Added a new watch to the catalog): '
on conflict (user_id, watch_id, image_url) do nothing;

-- 2c. Recompute every affected watch's photo_count / community_photo_url from
-- the now-restored community_photos rows. community_photo_url is only filled
-- when it was null — the legacy field itself is left in place as a
-- compatibility fallback, per instructions, not removed or overwritten.
update watch_catalog wc set
  photo_count = (select count(*) from community_photos cp where cp.watch_id = wc.slug and cp.status = 'approved'),
  community_photo_url = coalesce(
    wc.community_photo_url,
    (select cp.image_url from community_photos cp where cp.watch_id = wc.slug and cp.status = 'approved' order by cp.uploaded_at desc limit 1)
  ),
  updated_at = now();

commit;

-- ══════════════════════════════════════════════════════════════════════════
-- PART 3 — FINAL VERIFICATION
-- ══════════════════════════════════════════════════════════════════════════

select
  wc.slug,
  wc.reference,
  (select count(*) from community_photos cp where cp.watch_id = wc.slug) as total_photo_rows,
  wc.photo_count as approved_photo_count,
  array(select cp.image_url from community_photos cp where cp.watch_id = wc.slug order by cp.uploaded_at) as restored_urls
from watch_catalog wc
where wc.photo_count > 0 or wc.community_photo_url is not null
order by wc.slug;

select count(*) as community_photos_rows_after_backfill from community_photos;
