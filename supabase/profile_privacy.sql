-- Profile privacy settings: who can see a shelf, and whether its value shows.
--
--   is_private        true  → only mutual followers see the shelf (the old,
--                             and still default, behaviour)
--                     false → any signed-in user who isn't blocked sees it
--   show_shelf_value  false → visitors never see the estimated value
--
-- Visitors now read a shelf only through visible_shelf(), which returns the
-- public columns (watch, photos, added date). The private ownership fields
-- (purchase price and date, condition, notes...) are no longer readable by
-- anyone but the owner: collection_items SELECT becomes owner-only.

alter table public.profiles
  add column if not exists is_private boolean not null default true,
  add column if not exists show_shelf_value boolean not null default true;

grant update (is_private, show_shelf_value) on public.profiles to authenticated;

drop policy if exists "collection readable" on public.collection_items;
create policy "collection readable" on public.collection_items
  for select using (user_id = auth.uid());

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
  join profiles p on p.id = c.user_id
  where c.user_id = p_uid
    and auth.uid() is not null
    and (
      p_uid = auth.uid()
      or (
        not public.is_blocked_with(p_uid)
        and (
          not p.is_private
          or exists (
            select 1
            from follows f1
            join follows f2 on f2.follower_id = f1.followee_id and f2.followee_id = f1.follower_id
            where f1.follower_id = p_uid and f1.followee_id = auth.uid()
          )
        )
      )
    )
  order by c.added_at desc;
$$;

revoke all on function public.visible_shelf(uuid) from public, anon;
grant execute on function public.visible_shelf(uuid) to authenticated;
