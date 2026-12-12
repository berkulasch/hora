-- Migration: a room post can carry a watch picture forwarded from elsewhere in
-- the app (a watch page, someone's shelf, Explore), so members can talk about
-- it. Rooms no longer take new camera photos; image_url stays for old posts.
-- Run after room_post_images.sql. Safe to re-run.

alter table group_posts add column if not exists shared_photo_url text;
alter table group_posts add column if not exists shared_watch_id text;
alter table group_posts add column if not exists shared_watch_label text;
alter table group_posts add column if not exists shared_owner_id uuid
  references profiles(id) on delete set null;
alter table group_posts add column if not exists shared_owner_username text;

-- Only pictures already in the app's own storage can be forwarded, and a
-- forwarded picture always names the watch it shows.
alter table group_posts drop constraint if exists group_posts_shared_photo_check;
alter table group_posts add constraint group_posts_shared_photo_check
  check (
    shared_photo_url is null
    or (
      starts_with(shared_photo_url, watch_photo_prefix())
      and shared_watch_id is not null
      and length(coalesce(shared_watch_label, '')) <= 120
    )
  );

-- A forwarded picture is enough on its own; the note is optional.
alter table group_posts drop constraint if exists group_posts_content_check;
alter table group_posts add constraint group_posts_content_check
  check (
    length(content) <= 500
    and (length(content) >= 1 or image_url is not null or shared_photo_url is not null)
  );

-- The owner's name shown under a forwarded picture comes from their profile,
-- never from the sender, so a picture can't be credited to someone else's name.
create or replace function stamp_shared_owner()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.shared_owner_id is null then
    new.shared_owner_username := null;
  else
    select p.username into new.shared_owner_username
    from profiles p
    where p.id = new.shared_owner_id;
  end if;
  return new;
end;
$$;

drop trigger if exists group_posts_stamp_shared_owner on group_posts;
create trigger group_posts_stamp_shared_owner
  before insert on group_posts
  for each row execute function stamp_shared_owner();
