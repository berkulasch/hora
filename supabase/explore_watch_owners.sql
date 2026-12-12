-- explore_watch_owners: the owner line on Explore's watch cards. Applied by hand.
--
-- Per catalog watch, one row naming who to show:
--   1. the viewer, when the watch is on their own shelf;
--   2. otherwise the collector who most recently shelved it on a shelf the
--      viewer may see (can_view_collection: signed in, not blocked, public
--      shelf or mutual follow);
--   3. otherwise no one by name: owner_id is null and the card reads
--      "Private collector".
-- owner_count is every collector who has the watch, the number the card's
-- stats already show, so it reveals nothing new. Only public columns come
-- back: never purchase price, notes or condition, and a hidden owner's
-- identity and photos never leave the database.

drop function if exists public.explore_watch_owners(text[]);

create function public.explore_watch_owners(p_watch_ids text[])
returns table (
  watch_id text,
  owner_id uuid,
  owner_username text,
  owner_display_name text,
  owner_photo_url text,
  owner_count int,
  photos jsonb,
  cover_photo_id text
)
language sql
stable
security definer
set search_path = public
as $$
  with mine as (
    select auth.uid() as uid
  ),
  -- One row per collector and watch (their newest copy).
  per_owner as (
    select distinct on (c.watch_id, c.user_id)
      c.watch_id, c.user_id, c.added_at, c.photos, c.cover_photo_id
    from collection_items c, mine
    where mine.uid is not null
      and c.watch_id = any (p_watch_ids[1:200])
    order by c.watch_id, c.user_id, c.added_at desc
  ),
  shown as (
    select o.*,
      count(*) over (partition by o.watch_id) as n,
      case
        when o.user_id = (select uid from mine) then 0
        when public.can_view_collection(o.user_id) then 1
        else 2
      end as tier
    from per_owner o
  ),
  ranked as (
    select s.*, row_number() over (partition by s.watch_id order by s.tier, s.added_at desc) as rn
    from shown s
  )
  select
    r.watch_id,
    case when r.tier < 2 then p.id end,
    case when r.tier < 2 then p.username end,
    case when r.tier < 2 then p.display_name end,
    case when r.tier < 2 then p.photo_url end,
    r.n::int,
    case when r.tier < 2 then r.photos end,
    case when r.tier < 2 then r.cover_photo_id end
  from ranked r
  join profiles p on p.id = r.user_id
  where r.rn = 1;
$$;

revoke all on function public.explore_watch_owners(text[]) from public, anon;
grant execute on function public.explore_watch_owners(text[]) to authenticated;
