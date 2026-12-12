-- Wishlist visibility: an owner can choose to show their wishlist on their
-- profile. Off by default (wishlists used to be owner-only). When on, the
-- same people who can see the shelf can see the wishlist: everyone for a
-- public profile, mutual followers for a private one.
--
-- Visitors read it through visible_wishlist(), which returns only the watch
-- and the date: never priority, target price or notes.

alter table public.profiles
  add column if not exists show_wishlist boolean not null default false;

grant update (show_wishlist) on public.profiles to authenticated;

-- Shared access rule for a visitor looking at p_uid's collection.
create or replace function public.can_view_collection(p_uid uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select auth.uid() is not null
    and (
      p_uid = auth.uid()
      or (
        not public.is_blocked_with(p_uid)
        and (
          not coalesce((select is_private from profiles where id = p_uid), true)
          or exists (
            select 1
            from follows f1
            join follows f2 on f2.follower_id = f1.followee_id and f2.followee_id = f1.follower_id
            where f1.follower_id = p_uid and f1.followee_id = auth.uid()
          )
        )
      )
    );
$$;

revoke all on function public.can_view_collection(uuid) from public, anon;
grant execute on function public.can_view_collection(uuid) to authenticated;

create or replace function public.visible_shelf(p_uid uuid)
returns table (
  id uuid,
  watch_id text,
  photos jsonb,
  cover_photo_id text,
  selected_community_photo_id uuid,
  added_at timestamptz
)
language sql
stable
security definer
set search_path = public
as $$
  select c.id, c.watch_id, c.photos, c.cover_photo_id, c.selected_community_photo_id, c.added_at
  from collection_items c
  where c.user_id = p_uid
    and public.can_view_collection(p_uid)
  order by c.added_at desc;
$$;

create or replace function public.visible_wishlist(p_uid uuid)
returns table (id uuid, watch_id text, added_at timestamptz)
language sql
stable
security definer
set search_path = public
as $$
  select w.id, w.watch_id, w.added_at
  from wishlist_items w
  join profiles p on p.id = w.user_id
  where w.user_id = p_uid
    and (p_uid = auth.uid() or p.show_wishlist)
    and public.can_view_collection(p_uid)
  order by w.added_at desc;
$$;

revoke all on function public.visible_wishlist(uuid) from public, anon;
grant execute on function public.visible_wishlist(uuid) to authenticated;
