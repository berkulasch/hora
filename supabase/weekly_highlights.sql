-- "This week" on Explore: which watches people are wanting, shelving and
-- rating right now. Returns aggregate counts only — never who did what — so
-- it can read every shelf and wishlist (security definer) without exposing
-- private items.
--
-- hype = 3 × shelf adds + 2 × wishlist adds + ratings + 2 × reviews, all
-- inside the window. The app asks for 7 days first and widens the window
-- when the community has been quiet.
--
-- IMPORTANT: run this in the Supabase SQL editor; editing the file does not
-- change the live database. Idempotent: safe to run more than once.

create or replace function public.weekly_highlights(p_days int default 7)
returns table (
  watch_id text,
  shelf_adds int,
  wishlist_adds int,
  rating_count int,
  rating_avg numeric,
  review_count int,
  hype int
)
language sql
stable
security definer
set search_path = public
as $$
  with since as (select now() - make_interval(days => greatest(1, least(p_days, 3650))) as t),
  shelf as (
    select ci.watch_id, count(distinct ci.user_id)::int n
    from collection_items ci, since where ci.added_at >= since.t group by 1
  ),
  wish as (
    select wi.watch_id, count(distinct wi.user_id)::int n
    from wishlist_items wi, since where wi.added_at >= since.t group by 1
  ),
  rate as (
    select wr.watch_id, count(*)::int n, round(avg(wr.rating)::numeric, 1) a
    from watch_ratings wr, since where coalesce(wr.updated_at, wr.created_at) >= since.t group by 1
  ),
  rev as (
    select r.watch_id, count(*)::int n
    from reviews r, since where r.created_at >= since.t group by 1
  ),
  ids as (
    select watch_id from shelf union select watch_id from wish
    union select watch_id from rate union select watch_id from rev
  )
  select
    ids.watch_id,
    coalesce(shelf.n, 0),
    coalesce(wish.n, 0),
    coalesce(rate.n, 0),
    rate.a,
    coalesce(rev.n, 0),
    (3 * coalesce(shelf.n, 0) + 2 * coalesce(wish.n, 0) + coalesce(rate.n, 0) + 2 * coalesce(rev.n, 0))::int
  from ids
  join watch_catalog wc on wc.slug = ids.watch_id
  left join shelf on shelf.watch_id = ids.watch_id
  left join wish on wish.watch_id = ids.watch_id
  left join rate on rate.watch_id = ids.watch_id
  left join rev on rev.watch_id = ids.watch_id
  order by 7 desc
  limit 60;
$$;

revoke all on function public.weekly_highlights(int) from public, anon;
grant execute on function public.weekly_highlights(int) to authenticated;

-- Verification
select * from public.weekly_highlights(7) limit 5;
