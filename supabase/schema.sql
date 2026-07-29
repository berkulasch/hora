-- WristShelf — Supabase schema
-- Run this once in the Supabase SQL editor (Dashboard → SQL Editor → New query → paste → Run).
-- Idempotent-ish: uses IF NOT EXISTS / OR REPLACE where possible, but intended for a fresh project.

-- ─── Profiles ────────────────────────────────────────────────────────────────

create table if not exists profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  username text not null default '',
  display_name text not null default '',
  photo_url text,
  bio text,
  location text,
  followers_count int not null default 0,
  following_count int not null default 0,
  created_at timestamptz not null default now()
);

alter table profiles enable row level security;

create policy "profiles readable by signed-in" on profiles
  for select to authenticated using (true);
create policy "insert own profile" on profiles
  for insert to authenticated with check (id = auth.uid());
create policy "update own profile" on profiles
  for update to authenticated using (id = auth.uid());

-- Auto-create a profile row on signup (display name from signUp metadata).
create or replace function public.handle_new_user()
returns trigger
language plpgsql security definer set search_path = public
as $$
declare
  fallback text;
begin
  fallback := coalesce(
    nullif(trim(new.raw_user_meta_data ->> 'display_name'), ''),
    nullif(split_part(coalesce(new.email, ''), '@', 1), ''),
    'collector'
  );
  insert into public.profiles (id, username, display_name)
  values (
    new.id,
    lower(regexp_replace(fallback, '[^a-zA-Z0-9_]', '_', 'g')),
    fallback
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ─── Watch catalog ───────────────────────────────────────────────────────────

create table if not exists watch_catalog (
  slug text primary key,
  brand text not null,
  model text not null,
  reference text not null,
  collection_name text,
  nickname text,
  description text,
  categories text[] not null default '{}',
  release_year int,
  discontinued boolean not null default false,
  submitted_by uuid references profiles (id) on delete set null,
  price jsonb not null default '{"msrp": null, "currency": "USD", "marketPriceUsd": 0}',
  specifications jsonb not null default '{}',
  community_photo_url text,
  stock_photo_url text,
  collectors_count int not null default 0,
  wishlist_count int not null default 0,
  review_count int not null default 0,
  rating_count int not null default 0,
  rating_average numeric not null default 0,
  rating_distribution jsonb not null default '{"1":0,"2":0,"3":0,"4":0,"5":0,"6":0,"7":0,"8":0,"9":0,"10":0}',
  photo_count int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table watch_catalog enable row level security;

create policy "catalog readable by signed-in" on watch_catalog
  for select to authenticated using (true);
create policy "community members may submit watches" on watch_catalog
  for insert to authenticated
  with check (
    submitted_by = auth.uid()
    and length(brand) between 1 and 80
    and length(model) between 1 and 120
    and length(reference) between 1 and 40
    and discontinued = false
  );
-- No client update/delete; counters are maintained by security-definer triggers.

-- ─── User collections (custom groupings) ────────────────────────────────────

create table if not exists user_collections (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references profiles (id) on delete cascade,
  name text not null,
  description text not null default '',
  icon text not null default 'watch',
  color text not null default '#D4AF37',
  cover_photo_uri text,
  pinned boolean,
  is_public boolean not null default false,
  followers_count int not null default 0,
  likes_count int not null default 0,
  created_at timestamptz not null default now()
);

alter table user_collections enable row level security;

create policy "own or public user_collections readable" on user_collections
  for select to authenticated using (user_id = auth.uid() or is_public = true);
create policy "manage own user_collections" on user_collections
  for insert to authenticated with check (user_id = auth.uid());
create policy "update own user_collections" on user_collections
  for update to authenticated using (user_id = auth.uid());
create policy "delete own user_collections" on user_collections
  for delete to authenticated using (user_id = auth.uid());

-- ─── Collection items ────────────────────────────────────────────────────────

create table if not exists collection_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references profiles (id) on delete cascade,
  watch_id text not null references watch_catalog (slug) on delete cascade,
  collection_id uuid references user_collections (id) on delete set null,
  photos jsonb not null default '[]',
  cover_photo_id text,
  -- A community photo the owner picked as their personal display image for this
  -- watch; takes precedence over cover_photo_id. Cleared whenever cover_photo_id
  -- is set again (only one display-photo source is authoritative at a time).
  selected_photo_url text,
  -- The source community_photos.id for selected_photo_url — lets the app check
  -- the selection is still valid/approved without relying on fragile URL equality.
  selected_photo_id text,
  purchase_date bigint,
  purchase_price_usd numeric,
  condition text,
  warranty_status text,
  has_box_and_papers boolean,
  notes text,
  is_public boolean not null default false,
  likes_count int not null default 0,
  added_at timestamptz not null default now()
);

create index if not exists collection_items_user_idx on collection_items (user_id, added_at desc);

-- One row per (user, watch, collection) — a watch may appear in several custom
-- collections, but never twice in the same one (coalesce folds null collection_id
-- to a sentinel so nulls collide for uniqueness instead of Postgres' default
-- "every NULL is distinct" behavior).
create unique index if not exists collection_items_user_watch_collection_uidx
  on collection_items (user_id, watch_id, coalesce(collection_id, '00000000-0000-0000-0000-000000000000'::uuid));

-- DELETE events under logical replication only carry the primary key by default,
-- so the app's `user_id=eq.` filtered realtime subscription never matches on
-- delete. FULL makes DELETE events carry every column.
alter table collection_items replica identity full;

alter table collection_items enable row level security;

create policy "own collection readable" on collection_items
  for select to authenticated using (user_id = auth.uid());
create policy "manage own collection" on collection_items
  for insert to authenticated with check (user_id = auth.uid());
create policy "update own collection" on collection_items
  for update to authenticated using (user_id = auth.uid());
create policy "delete own collection" on collection_items
  for delete to authenticated using (user_id = auth.uid());

-- ─── Wishlist items ──────────────────────────────────────────────────────────

create table if not exists wishlist_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references profiles (id) on delete cascade,
  watch_id text not null references watch_catalog (slug) on delete cascade,
  priority text,
  target_price_usd numeric,
  notes text,
  is_public boolean not null default false,
  likes_count int not null default 0,
  added_at timestamptz not null default now()
);

create index if not exists wishlist_items_user_idx on wishlist_items (user_id, added_at desc);

-- One row per (user, watch) — no sub-collections here.
create unique index if not exists wishlist_items_user_watch_uidx
  on wishlist_items (user_id, watch_id);

alter table wishlist_items replica identity full;

alter table wishlist_items enable row level security;

create policy "own wishlist readable" on wishlist_items
  for select to authenticated using (user_id = auth.uid());
create policy "manage own wishlist" on wishlist_items
  for insert to authenticated with check (user_id = auth.uid());
create policy "update own wishlist" on wishlist_items
  for update to authenticated using (user_id = auth.uid());
create policy "delete own wishlist" on wishlist_items
  for delete to authenticated using (user_id = auth.uid());

-- Keep watch_catalog collectors/wishlist counters accurate.
create or replace function public.refresh_watch_counts()
returns trigger
language plpgsql security definer set search_path = public
as $$
declare
  w text;
begin
  w := coalesce(new.watch_id, old.watch_id);
  update watch_catalog set
    collectors_count = (select count(distinct user_id) from collection_items where watch_id = w),
    wishlist_count = (select count(distinct user_id) from wishlist_items where watch_id = w),
    updated_at = now()
  where slug = w;
  return coalesce(new, old);
end;
$$;

drop trigger if exists collection_items_counts on collection_items;
create trigger collection_items_counts
  after insert or delete on collection_items
  for each row execute function public.refresh_watch_counts();

drop trigger if exists wishlist_items_counts on wishlist_items;
create trigger wishlist_items_counts
  after insert or delete on wishlist_items
  for each row execute function public.refresh_watch_counts();

-- ─── Portfolio snapshots ─────────────────────────────────────────────────────

create table if not exists portfolio_snapshots (
  user_id uuid not null references profiles (id) on delete cascade,
  date text not null,
  value numeric not null default 0,
  watch_count int not null default 0,
  recorded_at timestamptz not null default now(),
  primary key (user_id, date)
);

alter table portfolio_snapshots enable row level security;

create policy "own snapshots" on portfolio_snapshots
  for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

-- ─── Follows ─────────────────────────────────────────────────────────────────

create table if not exists follows (
  follower_id uuid not null references profiles (id) on delete cascade,
  followee_id uuid not null references profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (follower_id, followee_id),
  check (follower_id <> followee_id)
);

alter table follows enable row level security;

create policy "follows readable by signed-in" on follows
  for select to authenticated using (true);
create policy "follow as self" on follows
  for insert to authenticated with check (follower_id = auth.uid());
create policy "unfollow as self" on follows
  for delete to authenticated using (follower_id = auth.uid());

create or replace function public.refresh_follow_counts()
returns trigger
language plpgsql security definer set search_path = public
as $$
declare
  f uuid; t uuid;
begin
  f := coalesce(new.follower_id, old.follower_id);
  t := coalesce(new.followee_id, old.followee_id);
  update profiles set following_count = (select count(*) from follows where follower_id = f) where id = f;
  update profiles set followers_count = (select count(*) from follows where followee_id = t) where id = t;
  return coalesce(new, old);
end;
$$;

drop trigger if exists follows_counts on follows;
create trigger follows_counts
  after insert or delete on follows
  for each row execute function public.refresh_follow_counts();

-- ─── Posts (home feed) ───────────────────────────────────────────────────────

create table if not exists posts (
  id uuid primary key default gen_random_uuid(),
  author_id uuid not null references profiles (id) on delete cascade,
  author_username text not null default '',
  author_display_name text not null default '',
  content text not null check (length(content) between 1 and 500),
  watch_id text,
  image_url text,
  likes_count int not null default 0,
  comments_count int not null default 0,
  created_at timestamptz not null default now()
);

create index if not exists posts_author_idx on posts (author_id, created_at desc);

alter table posts enable row level security;

create policy "posts readable by signed-in" on posts
  for select to authenticated using (true);
create policy "create own posts" on posts
  for insert to authenticated with check (author_id = auth.uid());
create policy "delete own posts" on posts
  for delete to authenticated using (author_id = auth.uid());

create table if not exists post_likes (
  post_id uuid not null references posts (id) on delete cascade,
  user_id uuid not null references profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (post_id, user_id)
);

alter table post_likes enable row level security;

create policy "post likes readable" on post_likes
  for select to authenticated using (true);
create policy "like as self" on post_likes
  for insert to authenticated with check (user_id = auth.uid());
create policy "unlike as self" on post_likes
  for delete to authenticated using (user_id = auth.uid());

create table if not exists post_comments (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references posts (id) on delete cascade,
  author_id uuid not null references profiles (id) on delete cascade,
  author_username text not null default '',
  author_display_name text not null default '',
  content text not null check (length(content) between 1 and 500),
  created_at timestamptz not null default now()
);

create index if not exists post_comments_post_idx on post_comments (post_id, created_at asc);

alter table post_comments enable row level security;

create policy "post comments readable" on post_comments
  for select to authenticated using (true);
create policy "comment as self" on post_comments
  for insert to authenticated with check (author_id = auth.uid());
create policy "delete own comments" on post_comments
  for delete to authenticated using (author_id = auth.uid());

create or replace function public.refresh_post_counts()
returns trigger
language plpgsql security definer set search_path = public
as $$
declare
  p uuid;
begin
  p := coalesce(new.post_id, old.post_id);
  update posts set
    likes_count = (select count(*) from post_likes where post_id = p),
    comments_count = (select count(*) from post_comments where post_id = p)
  where id = p;
  return coalesce(new, old);
end;
$$;

drop trigger if exists post_likes_counts on post_likes;
create trigger post_likes_counts
  after insert or delete on post_likes
  for each row execute function public.refresh_post_counts();

drop trigger if exists post_comments_counts on post_comments;
create trigger post_comments_counts
  after insert or delete on post_comments
  for each row execute function public.refresh_post_counts();

-- ─── Groups ──────────────────────────────────────────────────────────────────

create table if not exists groups (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(name) between 1 and 60),
  description text not null default '',
  cover_photo_url text,
  visibility text not null default 'public',
  creator_id uuid not null references profiles (id) on delete cascade,
  member_count int not null default 0,
  post_count int not null default 0,
  pinned_post_id uuid,
  created_at timestamptz not null default now()
);

alter table groups enable row level security;

create policy "groups readable by signed-in" on groups
  for select to authenticated using (true);
create policy "create group as self" on groups
  for insert to authenticated with check (creator_id = auth.uid() and visibility = 'public');
create policy "creator updates group" on groups
  for update to authenticated using (creator_id = auth.uid());
create policy "creator deletes group" on groups
  for delete to authenticated using (creator_id = auth.uid());

create table if not exists group_members (
  group_id uuid not null references groups (id) on delete cascade,
  user_id uuid not null references profiles (id) on delete cascade,
  username text not null default '',
  display_name text not null default '',
  role text not null default 'member' check (role in ('admin', 'member')),
  joined_at timestamptz not null default now(),
  primary key (group_id, user_id)
);

create index if not exists group_members_user_idx on group_members (user_id);

alter table group_members enable row level security;

create policy "group members readable" on group_members
  for select to authenticated using (true);
create policy "join as self" on group_members
  for insert to authenticated with check (
    user_id = auth.uid()
    and (
      role = 'member'
      or (role = 'admin' and exists (
        select 1 from groups g where g.id = group_members.group_id and g.creator_id = auth.uid()
      ))
    )
  );
create policy "leave as self" on group_members
  for delete to authenticated using (user_id = auth.uid());

create or replace function public.refresh_group_member_count()
returns trigger
language plpgsql security definer set search_path = public
as $$
declare
  g uuid;
begin
  g := coalesce(new.group_id, old.group_id);
  update groups set member_count = (select count(*) from group_members where group_id = g) where id = g;
  return coalesce(new, old);
end;
$$;

drop trigger if exists group_members_counts on group_members;
create trigger group_members_counts
  after insert or delete on group_members
  for each row execute function public.refresh_group_member_count();

create table if not exists group_posts (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references groups (id) on delete cascade,
  author_id uuid not null references profiles (id) on delete cascade,
  author_username text not null default '',
  author_display_name text not null default '',
  content text not null check (length(content) between 1 and 500),
  image_url text,
  likes_count int not null default 0,
  comments_count int not null default 0,
  created_at timestamptz not null default now()
);

create index if not exists group_posts_group_idx on group_posts (group_id, created_at desc);
create index if not exists group_posts_created_idx on group_posts (created_at desc);

alter table group_posts enable row level security;

create policy "group posts readable" on group_posts
  for select to authenticated using (true);
create policy "members post in group" on group_posts
  for insert to authenticated with check (
    author_id = auth.uid()
    and exists (
      select 1 from group_members m
      where m.group_id = group_posts.group_id and m.user_id = auth.uid()
    )
  );
create policy "author or creator deletes group post" on group_posts
  for delete to authenticated using (
    author_id = auth.uid()
    or exists (
      select 1 from groups g where g.id = group_posts.group_id and g.creator_id = auth.uid()
    )
  );

create or replace function public.refresh_group_post_count()
returns trigger
language plpgsql security definer set search_path = public
as $$
declare
  g uuid;
begin
  g := coalesce(new.group_id, old.group_id);
  update groups set post_count = (select count(*) from group_posts where group_id = g) where id = g;
  return coalesce(new, old);
end;
$$;

drop trigger if exists group_posts_counts on group_posts;
create trigger group_posts_counts
  after insert or delete on group_posts
  for each row execute function public.refresh_group_post_count();

create table if not exists group_post_likes (
  post_id uuid not null references group_posts (id) on delete cascade,
  user_id uuid not null references profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (post_id, user_id)
);

alter table group_post_likes enable row level security;

create policy "group post likes readable" on group_post_likes
  for select to authenticated using (true);
create policy "like group post as self" on group_post_likes
  for insert to authenticated with check (user_id = auth.uid());
create policy "unlike group post as self" on group_post_likes
  for delete to authenticated using (user_id = auth.uid());

create table if not exists group_post_comments (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references group_posts (id) on delete cascade,
  author_id uuid not null references profiles (id) on delete cascade,
  author_username text not null default '',
  author_display_name text not null default '',
  content text not null check (length(content) between 1 and 500),
  created_at timestamptz not null default now()
);

create index if not exists group_post_comments_post_idx on group_post_comments (post_id, created_at asc);

alter table group_post_comments enable row level security;

create policy "group post comments readable" on group_post_comments
  for select to authenticated using (true);
create policy "comment group post as self" on group_post_comments
  for insert to authenticated with check (author_id = auth.uid());
create policy "delete own group post comments" on group_post_comments
  for delete to authenticated using (author_id = auth.uid());

create or replace function public.refresh_group_post_counts()
returns trigger
language plpgsql security definer set search_path = public
as $$
declare
  p uuid;
begin
  p := coalesce(new.post_id, old.post_id);
  update group_posts set
    likes_count = (select count(*) from group_post_likes where post_id = p),
    comments_count = (select count(*) from group_post_comments where post_id = p)
  where id = p;
  return coalesce(new, old);
end;
$$;

drop trigger if exists group_post_likes_counts on group_post_likes;
create trigger group_post_likes_counts
  after insert or delete on group_post_likes
  for each row execute function public.refresh_group_post_counts();

drop trigger if exists group_post_comments_counts on group_post_comments;
create trigger group_post_comments_counts
  after insert or delete on group_post_comments
  for each row execute function public.refresh_group_post_counts();

-- ─── Reviews ─────────────────────────────────────────────────────────────────

create table if not exists reviews (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references profiles (id) on delete cascade,
  watch_id text not null references watch_catalog (slug) on delete cascade,
  -- Whole numbers 1–10 only (10-star selector; no half points).
  rating int not null check (rating between 1 and 10),
  -- Title/review may be blank: a bare rating (no written review yet) is
  -- stored as the same row with title/review left empty, then filled in later
  -- if the user writes a review. review_count only counts rows with text.
  title text not null default '' check (length(title) <= 200),
  review text not null default '' check (length(review) <= 5000),
  photos jsonb not null default '[]',
  status text not null default 'published' check (status in ('published', 'removed')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, watch_id)
);

create index if not exists reviews_watch_idx on reviews (watch_id, created_at desc);

alter table reviews enable row level security;

create policy "reviews readable by signed-in" on reviews
  for select to authenticated using (true);
create policy "review as self" on reviews
  for insert to authenticated with check (user_id = auth.uid() and status = 'published');
create policy "update own reviews" on reviews
  for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "delete own reviews" on reviews
  for delete to authenticated using (user_id = auth.uid());

create or replace function public.refresh_watch_ratings()
returns trigger
language plpgsql security definer set search_path = public
as $$
declare
  w text;
begin
  w := coalesce(new.watch_id, old.watch_id);
  update watch_catalog set
    rating_count = (select count(*) from reviews where watch_id = w and status = 'published'),
    review_count = (select count(*) from reviews where watch_id = w and status = 'published' and length(trim(review)) > 0),
    rating_average = coalesce((select avg(rating) from reviews where watch_id = w and status = 'published'), 0),
    rating_distribution = (
      select jsonb_build_object(
        '1', count(*) filter (where rating = 1),
        '2', count(*) filter (where rating = 2),
        '3', count(*) filter (where rating = 3),
        '4', count(*) filter (where rating = 4),
        '5', count(*) filter (where rating = 5),
        '6', count(*) filter (where rating = 6),
        '7', count(*) filter (where rating = 7),
        '8', count(*) filter (where rating = 8),
        '9', count(*) filter (where rating = 9),
        '10', count(*) filter (where rating = 10)
      )
      from reviews where watch_id = w and status = 'published'
    ),
    updated_at = now()
  where slug = w;
  return coalesce(new, old);
end;
$$;

drop trigger if exists reviews_ratings on reviews;
create trigger reviews_ratings
  after insert or update or delete on reviews
  for each row execute function public.refresh_watch_ratings();

-- ─── Community photos ────────────────────────────────────────────────────────

create table if not exists community_photos (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references profiles (id) on delete cascade,
  watch_id text not null references watch_catalog (slug) on delete cascade,
  image_url text not null,
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  uploaded_at timestamptz not null default now()
);

-- One submission per (user, watch, photo) — a duplicate "Share" tap must never
-- create a second row for the same photo.
create unique index if not exists community_photos_user_watch_image_uidx
  on community_photos (user_id, watch_id, image_url);

alter table community_photos enable row level security;

create policy "approved or own community photos readable" on community_photos
  for select to authenticated using (status = 'approved' or user_id = auth.uid());
-- Sharing here is a deliberate, explicit user action ("Add to Catalog & Share"),
-- not an open contribution queue with a separate moderation step — every
-- submission is auto-approved by the trigger below regardless of the status
-- value the client sends.
create policy "submit community photo as self" on community_photos
  for insert to authenticated with check (user_id = auth.uid());

create or replace function public.approve_community_photo()
returns trigger
language plpgsql
as $$
begin
  new.status := 'approved';
  return new;
end;
$$;

drop trigger if exists community_photos_auto_approve on community_photos;
create trigger community_photos_auto_approve
  before insert on community_photos
  for each row execute function public.approve_community_photo();

-- Keep watch_catalog.photo_count / community_photo_url in sync with approved photos.
create or replace function public.refresh_watch_photo_count()
returns trigger
language plpgsql security definer set search_path = public
as $$
declare
  w text;
begin
  w := coalesce(new.watch_id, old.watch_id);
  update watch_catalog set
    photo_count = (select count(*) from community_photos where watch_id = w and status = 'approved'),
    community_photo_url = coalesce(
      community_photo_url,
      (select image_url from community_photos where watch_id = w and status = 'approved' order by uploaded_at desc limit 1)
    ),
    updated_at = now()
  where slug = w;
  return coalesce(new, old);
end;
$$;

drop trigger if exists community_photos_counts on community_photos;
create trigger community_photos_counts
  after insert or update or delete on community_photos
  for each row execute function public.refresh_watch_photo_count();

alter table community_photos replica identity full;

-- ─── Realtime ────────────────────────────────────────────────────────────────

alter publication supabase_realtime add table
  posts, post_likes, post_comments,
  groups, group_members, group_posts, group_post_likes, group_post_comments,
  collection_items, wishlist_items, user_collections, follows,
  watch_catalog, reviews, community_photos;

-- ─── Storage: watch photos bucket ───────────────────────────────────────────

insert into storage.buckets (id, name, public)
values ('watch-photos', 'watch-photos', true)
on conflict (id) do nothing;

-- Object keys look like 'users/{uid}/watchPhotos/...' — only the owner may write.
create policy "users upload own photos" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'watch-photos' and (storage.foldername(name))[2] = auth.uid()::text);

create policy "users delete own photos" on storage.objects
  for delete to authenticated
  using (bucket_id = 'watch-photos' and (storage.foldername(name))[2] = auth.uid()::text);
