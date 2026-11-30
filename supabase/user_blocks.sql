-- user_blocks: lets a user block another user (App Store guideline 1.2).
--
-- Blocking is two-way and enforced by the database, not the client:
--   - restrictive SELECT policies hide posts, comments, Room posts and
--     comments, reviews, community photos and notifications between the two
--     users, wherever the app queries them (including realtime);
--   - block_user() also removes any follow in either direction, and a
--     restrictive INSERT policy stops either side from following again.
-- Unblocking is deleting the row; content reappears on the next fetch.
--
-- Safe to re-run.

create table if not exists user_blocks (
  blocker_id uuid not null references profiles (id) on delete cascade,
  blocked_id uuid not null references profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker_id, blocked_id),
  check (blocker_id <> blocked_id)
);

create index if not exists user_blocks_blocked_idx on user_blocks (blocked_id);

alter table user_blocks enable row level security;

drop policy if exists "own blocks readable" on user_blocks;
create policy "own blocks readable" on user_blocks
  for select to authenticated using (blocker_id = auth.uid());

drop policy if exists "unblock as self" on user_blocks;
create policy "unblock as self" on user_blocks
  for delete to authenticated using (blocker_id = auth.uid());

-- Inserts go through block_user() so the follow cleanup always happens.
revoke insert, update on user_blocks from anon, authenticated;

-- True when the signed-in user and `other` have blocked each other in either
-- direction. Security definer so it can see the other side's block row.
create or replace function public.is_blocked_with(other uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select other is not null and exists (
    select 1 from user_blocks
    where (blocker_id = auth.uid() and blocked_id = other)
       or (blocker_id = other and blocked_id = auth.uid())
  );
$$;

revoke all on function public.is_blocked_with(uuid) from public, anon;
grant execute on function public.is_blocked_with(uuid) to authenticated;

create or replace function public.block_user(target uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'Not signed in';
  end if;
  if target is null or target = auth.uid() then
    raise exception 'You cannot block this account';
  end if;

  insert into user_blocks (blocker_id, blocked_id)
  values (auth.uid(), target)
  on conflict do nothing;

  delete from follows
  where (follower_id = auth.uid() and followee_id = target)
     or (follower_id = target and followee_id = auth.uid());
end;
$$;

revoke all on function public.block_user(uuid) from public, anon;
grant execute on function public.block_user(uuid) to authenticated;

-- Hide content between blocked users. Restrictive policies are ANDed with the
-- existing permissive ones, so nothing else about visibility changes.
drop policy if exists "hide blocked posts" on posts;
create policy "hide blocked posts" on posts
  as restrictive for select to authenticated using (not public.is_blocked_with(author_id));

drop policy if exists "hide blocked post comments" on post_comments;
create policy "hide blocked post comments" on post_comments
  as restrictive for select to authenticated using (not public.is_blocked_with(author_id));

drop policy if exists "hide blocked room posts" on group_posts;
create policy "hide blocked room posts" on group_posts
  as restrictive for select to authenticated using (not public.is_blocked_with(author_id));

drop policy if exists "hide blocked room post comments" on group_post_comments;
create policy "hide blocked room post comments" on group_post_comments
  as restrictive for select to authenticated using (not public.is_blocked_with(author_id));

drop policy if exists "hide blocked reviews" on reviews;
create policy "hide blocked reviews" on reviews
  as restrictive for select to authenticated using (not public.is_blocked_with(user_id));

drop policy if exists "hide blocked community photos" on community_photos;
create policy "hide blocked community photos" on community_photos
  as restrictive for select to authenticated using (not public.is_blocked_with(user_id));

drop policy if exists "hide blocked notifications" on notifications;
create policy "hide blocked notifications" on notifications
  as restrictive for select to authenticated using (not public.is_blocked_with(actor_id));

drop policy if exists "no follow across a block" on follows;
create policy "no follow across a block" on follows
  as restrictive for insert to authenticated with check (not public.is_blocked_with(followee_id));
