-- Merges duplicate watch_catalog rows that represent the same physical watch
-- (same brand + same reference, after normalizing) into one canonical record,
-- re-pointing every dependent row (collection_items, wishlist_items, reviews,
-- community_photos) instead of losing any user data.
--
-- Root cause this cleans up: two Gemini identifications of the literal same
-- watch can spell the brand slightly differently ("Hamilton" vs "Hamilton
-- Watch Co.") or word the model differently ("Jazzmaster Open Heart" vs
-- "Jazzmaster Open Heart Auto"), which used to compute a different catalog
-- slug and silently create a second row for a watch that was already in the
-- catalog. (The app-side matching/slug logic has been fixed separately to
-- stop this going forward — see matchWatchCatalog.ts / submitWatchCatalog.ts.
-- This script only cleans up rows that already exist from before that fix.)
--
-- Grouping key is deliberately conservative for this irreversible step: exact
-- match on lower(trim(brand)) + normalized reference (uppercase, whitespace
-- stripped). Model-name wording differences are NOT part of the grouping key —
-- by design, since the whole point is that model text can legitimately vary
-- for the same reference. Brand names that are merely *related* (not exactly
-- equal) are intentionally NOT auto-merged here — that fuzzier match is safe
-- for the app to use when linking future writes, but not safe for an
-- unattended, irreversible catalog-row deletion.
--
-- Run the PREVIEW block first and read it before running the MERGE block.

-- ─── PREVIEW — read this before running anything below ─────────────────────
with groups as (
  select
    lower(trim(brand)) as brand_key,
    upper(regexp_replace(reference, '\s+', '', 'g')) as ref_key,
    array_agg(slug order by created_at asc) as slugs,
    array_agg(brand order by created_at asc) as brands,
    array_agg(model order by created_at asc) as models,
    count(*) as n
  from watch_catalog
  group by 1, 2
  having count(*) > 1
)
select brand_key, ref_key, slugs, brands, models, n from groups order by n desc;

-- ─── MERGE — re-points dependents, recomputes counters, deletes duplicate rows ──
do $merge$
declare
  grp record;
  canonical text;
  dup text;
  dup_slug record;
begin
  for grp in
    select
      lower(trim(brand)) as brand_key,
      upper(regexp_replace(reference, '\s+', '', 'g')) as ref_key,
      (array_agg(slug order by created_at asc, slug asc))[1] as canonical_slug,
      array_remove(array_agg(slug order by created_at asc, slug asc), (array_agg(slug order by created_at asc, slug asc))[1]) as dup_slugs
    from watch_catalog
    group by 1, 2
    having count(*) > 1
  loop
    canonical := grp.canonical_slug;

    foreach dup in array grp.dup_slugs loop
      raise notice 'Merging % into canonical %', dup, canonical;

      -- collection_items: unique (user_id, watch_id, coalesce(collection_id, sentinel)).
      -- If a user already owns both the dup and the canonical watch in the same
      -- custom-collection bucket, keep the older row (their original add) and
      -- drop the newer duplicate instead of re-pointing into a conflict.
      delete from collection_items ci_dup
      using collection_items ci_canon
      where ci_dup.watch_id = dup
        and ci_canon.watch_id = canonical
        and ci_dup.user_id = ci_canon.user_id
        and coalesce(ci_dup.collection_id, '00000000-0000-0000-0000-000000000000'::uuid)
          = coalesce(ci_canon.collection_id, '00000000-0000-0000-0000-000000000000'::uuid)
        and ci_dup.added_at >= ci_canon.added_at;

      update collection_items set watch_id = canonical where watch_id = dup;

      -- wishlist_items: unique (user_id, watch_id). Same conflict rule.
      delete from wishlist_items wi_dup
      using wishlist_items wi_canon
      where wi_dup.watch_id = dup
        and wi_canon.watch_id = canonical
        and wi_dup.user_id = wi_canon.user_id
        and wi_dup.added_at >= wi_canon.added_at;

      update wishlist_items set watch_id = canonical where watch_id = dup;

      -- reviews: unique (user_id, watch_id). Keep whichever review is more
      -- recently updated (the more current opinion), drop the other.
      delete from reviews r_dup
      using reviews r_canon
      where r_dup.watch_id = dup
        and r_canon.watch_id = canonical
        and r_dup.user_id = r_canon.user_id
        and r_dup.updated_at <= r_canon.updated_at;

      update reviews set watch_id = canonical where watch_id = dup;

      -- community_photos: unique (user_id, watch_id, image_url). The same photo
      -- could only collide here if it was independently submitted under both slugs.
      delete from community_photos cp_dup
      using community_photos cp_canon
      where cp_dup.watch_id = dup
        and cp_canon.watch_id = canonical
        and cp_dup.user_id = cp_canon.user_id
        and cp_dup.image_url = cp_canon.image_url;

      update community_photos set watch_id = canonical where watch_id = dup;
    end loop;

    -- Recompute the canonical row's counters from the now-merged dependents
    -- (same aggregates the triggers maintain, run once here to catch up).
    update watch_catalog set
      collectors_count = (select count(distinct user_id) from collection_items where watch_id = canonical),
      wishlist_count = (select count(distinct user_id) from wishlist_items where watch_id = canonical),
      review_count = (select count(*) from reviews where watch_id = canonical and status = 'published' and length(trim(review)) > 0),
      rating_count = (select count(*) from reviews where watch_id = canonical and status = 'published'),
      rating_average = (select coalesce(avg(rating), 0) from reviews where watch_id = canonical and status = 'published'),
      rating_distribution = (
        select jsonb_build_object(
          '1', count(*) filter (where rating = 1), '2', count(*) filter (where rating = 2),
          '3', count(*) filter (where rating = 3), '4', count(*) filter (where rating = 4),
          '5', count(*) filter (where rating = 5), '6', count(*) filter (where rating = 6),
          '7', count(*) filter (where rating = 7), '8', count(*) filter (where rating = 8),
          '9', count(*) filter (where rating = 9), '10', count(*) filter (where rating = 10)
        )
        from reviews where watch_id = canonical and status = 'published'
      ),
      photo_count = (select count(*) from community_photos where watch_id = canonical and status = 'approved'),
      community_photo_url = coalesce(
        community_photo_url,
        (select image_url from community_photos where watch_id = canonical and status = 'approved' order by uploaded_at desc limit 1)
      ),
      updated_at = now()
    where slug = canonical;

    -- All dependents are re-pointed or resolved — the duplicate catalog shells
    -- themselves are safe to remove now (no user data lives on these rows
    -- beyond what's already been migrated above).
    delete from watch_catalog where slug = any(grp.dup_slugs);
  end loop;
end;
$merge$;

-- Verification — should return no rows once the merge above has run.
select
  lower(trim(brand)) as brand_key,
  upper(regexp_replace(reference, '\s+', '', 'g')) as ref_key,
  count(*) as n
from watch_catalog
group by 1, 2
having count(*) > 1;
