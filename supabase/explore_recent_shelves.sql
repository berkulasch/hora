-- recent_public_shelf_items: the newest watches on other collectors' shelves,
-- for the lead of Explore ("New on shelves"). Applied by hand.
--
-- Visibility matches visible_shelf: an item is returned only when its owner's
-- shelf is public, or the viewer and owner follow each other; blocked pairs
-- never see each other; the viewer's own items are excluded. Only items with
-- at least one owner photo are returned (no photo, no shelf). Only public
-- columns come back: never purchase price, notes or condition.

create or replace function public.recent_public_shelf_items(p_limit int default 20)
returns table (
  id uuid,
  watch_id text,
  photos jsonb,
  cover_photo_id text,
  added_at timestamptz,
  owner_id uuid,
  owner_username text,
  owner_display_name text,
  owner_photo_url text
)
language sql
stable
security definer
set search_path = public
as $$
  select
    c.id, c.watch_id, c.photos, c.cover_photo_id, c.added_at,
    p.id, p.username, p.display_name, p.photo_url
  from collection_items c
  join profiles p on p.id = c.user_id
  where auth.uid() is not null
    and c.user_id <> auth.uid()
    and jsonb_typeof(c.photos) = 'array'
    and jsonb_array_length(c.photos) > 0
    and not public.is_blocked_with(c.user_id)
    and (
      not p.is_private
      or exists (
        select 1
        from follows f1
        join follows f2 on f2.follower_id = f1.followee_id and f2.followee_id = f1.follower_id
        where f1.follower_id = c.user_id and f1.followee_id = auth.uid()
      )
    )
  order by c.added_at desc
  limit greatest(1, least(p_limit, 50));
$$;

revoke all on function public.recent_public_shelf_items(int) from public, anon;
grant execute on function public.recent_public_shelf_items(int) to authenticated;

-- Check:
-- select id, watch_id, owner_username, added_at from public.recent_public_shelf_items(10);
