-- WristShelf — security hardening (OWASP API3 / M4 / M8 fixes).
-- Run AFTER schema.sql and the other migrations, in the Supabase SQL editor.
-- Idempotent: safe to run any number of times.
--
-- RLS decides WHICH ROWS a client may write; it cannot restrict WHICH
-- COLUMNS. Column-level privileges do that. SECURITY DEFINER trigger
-- functions (counters, photo counts, ratings) run as the table owner and are
-- unaffected by these grants.

-- ─── Watch catalog: clients may only submit identity/spec fields and correct price ──

revoke insert, update on watch_catalog from anon, authenticated;
grant insert (
  slug, brand, model, reference, collection_name, nickname, description,
  categories, release_year, discontinued, submitted_by, price, specifications
) on watch_catalog to authenticated;
grant update (price) on watch_catalog to authenticated;

-- ─── Profiles: no client-written counters; usernames unique ────────────────

revoke insert, update on profiles from anon, authenticated;
grant insert (id, username, display_name, photo_url, bio, location) on profiles to authenticated;
grant update (username, display_name, photo_url, bio, location) on profiles to authenticated;

-- De-duplicate existing usernames (keep the oldest) before adding the index.
update profiles p
set username = p.username || '_' || substr(replace(p.id::text, '-', ''), 1, 6)
where p.username <> ''
  and exists (
    select 1 from profiles o
    where lower(o.username) = lower(p.username)
      and (o.created_at, o.id) < (p.created_at, p.id)
  );

create unique index if not exists profiles_username_uidx
  on profiles (lower(username)) where username <> '';

-- Signup must not fail on a username collision now that it's unique.
create or replace function public.handle_new_user()
returns trigger
language plpgsql security definer set search_path = public
as $$
declare
  fallback text;
  uname text;
begin
  fallback := coalesce(
    nullif(trim(new.raw_user_meta_data ->> 'display_name'), ''),
    nullif(split_part(coalesce(new.email, ''), '@', 1), ''),
    'collector'
  );
  uname := lower(regexp_replace(fallback, '[^a-zA-Z0-9_]', '_', 'g'));
  if exists (select 1 from public.profiles where lower(username) = uname) then
    uname := uname || '_' || substr(replace(new.id::text, '-', ''), 1, 6);
  end if;
  insert into public.profiles (id, username, display_name)
  values (new.id, uname, fallback)
  on conflict (id) do nothing;
  return new;
end;
$$;

-- ─── Posts / comments: author names and counters are server-stamped ────────

create or replace function public.stamp_author_fields()
returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  select coalesce(p.username, ''), coalesce(p.display_name, '')
    into new.author_username, new.author_display_name
  from profiles p
  where p.id = new.author_id;
  new.author_username := coalesce(new.author_username, '');
  new.author_display_name := coalesce(new.author_display_name, '');
  if tg_table_name in ('posts', 'group_posts') then
    new.likes_count := 0;
    new.comments_count := 0;
  end if;
  return new;
end;
$$;

drop trigger if exists posts_stamp_author on posts;
create trigger posts_stamp_author before insert on posts
  for each row execute function public.stamp_author_fields();
drop trigger if exists post_comments_stamp_author on post_comments;
create trigger post_comments_stamp_author before insert on post_comments
  for each row execute function public.stamp_author_fields();
drop trigger if exists group_posts_stamp_author on group_posts;
create trigger group_posts_stamp_author before insert on group_posts
  for each row execute function public.stamp_author_fields();
drop trigger if exists group_post_comments_stamp_author on group_post_comments;
create trigger group_post_comments_stamp_author before insert on group_post_comments
  for each row execute function public.stamp_author_fields();

-- ─── Image URLs must point at the uploader's own folder in our bucket ──────

-- EDIT THIS to your project's URL (same value as EXPO_PUBLIC_SUPABASE_URL).
create or replace function public.watch_photo_prefix()
returns text
language sql immutable
as $$ select 'https://rtkowhparbnzjnrmbzdx.supabase.co/storage/v1/object/public/watch-photos/users/' $$;

-- NOT VALID: enforced for new/updated rows without rejecting legacy rows.
alter table community_photos drop constraint if exists community_photos_image_url_own_bucket;
alter table community_photos add constraint community_photos_image_url_own_bucket
  check (starts_with(image_url, public.watch_photo_prefix() || user_id::text || '/')) not valid;

alter table posts drop constraint if exists posts_image_url_own_bucket;
alter table posts add constraint posts_image_url_own_bucket
  check (image_url is null or starts_with(image_url, public.watch_photo_prefix() || author_id::text || '/')) not valid;

alter table group_posts drop constraint if exists group_posts_image_url_own_bucket;
alter table group_posts add constraint group_posts_image_url_own_bucket
  check (image_url is null or starts_with(image_url, public.watch_photo_prefix() || author_id::text || '/')) not valid;

-- ─── Storage bucket: images only, bounded size ─────────────────────────────

update storage.buckets
set file_size_limit = 10 * 1024 * 1024,
    allowed_mime_types = array['image/jpeg', 'image/jpg', 'image/png', 'image/webp', 'image/heic', 'image/heif']
where id = 'watch-photos';

-- ─── identify-watch rate limiting (service-role only) ──────────────────────

create table if not exists vision_requests (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);
create index if not exists vision_requests_user_time_idx on vision_requests (user_id, created_at desc);
alter table vision_requests enable row level security;
-- No policies: anon/authenticated can't touch it; the edge function uses the service role.
revoke all on vision_requests from anon, authenticated;
