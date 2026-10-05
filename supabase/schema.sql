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
  collectors_count int not null default 0,
  wishlist_count int not null default 0,
  review_count int not null default 0,
  rating_count int not null default 0,
  rating_average numeric not null default 0,
  rating_distribution jsonb not null default '{"0":0,"1":0,"2":0,"3":0,"4":0,"5":0,"6":0,"7":0,"8":0,"9":0,"10":0}',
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

alter table collection_items enable row level security;

-- Shelf visibility: owner sees own; anyone else sees it only if the owner
-- follows them AND they follow the owner (mutual-follow gate).
create policy "collection readable" on collection_items
  for select to authenticated using (
    user_id = auth.uid()
    or exists (
      select 1
      from follows f1
      join follows f2
        on f2.follower_id = f1.followee_id
       and f2.followee_id = f1.follower_id
      where f1.follower_id = collection_items.user_id
        and f1.followee_id = auth.uid()
    )
  );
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

-- ─── Rooms (private, invite-code groups) ─────────────────────────────────────
-- Rooms are never listed publicly: a user can only see a room they created or
-- joined by redeeming its invite code. Creation and joining go through the
-- security-definer RPCs below so RLS never has to expose unjoined rooms.

create table if not exists groups (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(name) between 1 and 60),
  description text not null default '',
  cover_photo_url text,
  visibility text not null default 'private' check (visibility in ('public', 'private')),
  invite_code text not null unique,
  creator_id uuid not null references profiles (id) on delete cascade,
  member_count int not null default 0,
  post_count int not null default 0,
  pinned_post_id uuid,
  created_at timestamptz not null default now()
);

alter table groups enable row level security;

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

-- Security-definer membership check: policies on group_members can't query
-- group_members directly without recursing into themselves.
create or replace function public.is_room_member(gid uuid)
returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (
    select 1 from group_members m where m.group_id = gid and m.user_id = auth.uid()
  );
$$;

drop policy if exists "groups readable by signed-in" on groups;
drop policy if exists "create group as self" on groups;
drop policy if exists "creator updates group" on groups;
drop policy if exists "creator deletes group" on groups;
drop policy if exists "rooms readable by members" on groups;

create policy "rooms readable by members" on groups
  for select to authenticated
  using (visibility = 'public' or creator_id = auth.uid() or public.is_room_member(id));
create policy "creator updates group" on groups
  for update to authenticated using (creator_id = auth.uid());
create policy "creator deletes group" on groups
  for delete to authenticated using (creator_id = auth.uid());

drop policy if exists "group members readable" on group_members;
drop policy if exists "join as self" on group_members;
drop policy if exists "leave as self" on group_members;
drop policy if exists "room members readable by members" on group_members;
drop policy if exists "leave or be removed by creator" on group_members;

create policy "room members readable by members" on group_members
  for select to authenticated using (public.is_room_member(group_id));
create policy "leave or be removed by creator" on group_members
  for delete to authenticated using (
    user_id = auth.uid()
    or exists (select 1 from groups g where g.id = group_members.group_id and g.creator_id = auth.uid())
  );

create or replace function public.generate_room_code()
returns text
language plpgsql
as $$
declare
  alphabet constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  code text;
begin
  loop
    code := '';
    for i in 1..8 loop
      code := code || substr(alphabet, 1 + floor(random() * length(alphabet))::int, 1);
    end loop;
    exit when not exists (select 1 from groups where invite_code = code);
  end loop;
  return code;
end;
$$;

create or replace function public.create_room(p_name text, p_description text default '')
returns groups
language plpgsql security definer set search_path = public
as $$
declare
  me uuid := auth.uid();
  p profiles%rowtype;
  g groups%rowtype;
begin
  if me is null then raise exception 'Not signed in'; end if;
  select * into p from profiles where id = me;
  insert into groups (name, description, visibility, invite_code, creator_id)
  values (trim(p_name), coalesce(p_description, ''), 'private', public.generate_room_code(), me)
  returning * into g;
  insert into group_members (group_id, user_id, username, display_name, role)
  values (g.id, me, coalesce(p.username, ''), coalesce(p.display_name, ''), 'admin');
  return g;
end;
$$;

create or replace function public.join_room_by_code(p_code text)
returns uuid
language plpgsql security definer set search_path = public
as $$
declare
  me uuid := auth.uid();
  p profiles%rowtype;
  gid uuid;
begin
  if me is null then raise exception 'Not signed in'; end if;
  select id into gid from groups where invite_code = upper(trim(p_code));
  if gid is null then raise exception 'Invalid code'; end if;
  select * into p from profiles where id = me;
  insert into group_members (group_id, user_id, username, display_name, role)
  values (gid, me, coalesce(p.username, ''), coalesce(p.display_name, ''), 'member')
  on conflict (group_id, user_id) do nothing;
  return gid;
end;
$$;

create or replace function public.regenerate_room_code(p_group uuid)
returns text
language plpgsql security definer set search_path = public
as $$
declare
  code text;
begin
  if not exists (select 1 from groups where id = p_group and creator_id = auth.uid()) then
    raise exception 'Only the room creator can regenerate the code';
  end if;
  code := public.generate_room_code();
  update groups set invite_code = code where id = p_group;
  return code;
end;
$$;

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
  content text not null default '',
  image_url text,
  likes_count int not null default 0,
  comments_count int not null default 0,
  created_at timestamptz not null default now(),
  -- A post needs text, a photo, or both.
  constraint group_posts_content_check
    check (length(content) <= 500 and (length(content) >= 1 or image_url is not null))
);

create index if not exists group_posts_group_idx on group_posts (group_id, created_at desc);
create index if not exists group_posts_created_idx on group_posts (created_at desc);

alter table group_posts enable row level security;

drop policy if exists "group posts readable" on group_posts;
drop policy if exists "members post in group" on group_posts;
drop policy if exists "author or creator deletes group post" on group_posts;
drop policy if exists "room posts readable by members" on group_posts;

create policy "room posts readable by members" on group_posts
  for select to authenticated using (public.is_room_member(group_id));
create policy "members post in group" on group_posts
  for insert to authenticated with check (author_id = auth.uid() and public.is_room_member(group_id));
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

-- Security-definer lookup for like/comment policies (avoids re-evaluating the
-- group_posts select policy inside another policy).
create or replace function public.is_room_post_member(pid uuid)
returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (
    select 1 from group_posts p
    join group_members m on m.group_id = p.group_id
    where p.id = pid and m.user_id = auth.uid()
  );
$$;

create table if not exists group_post_likes (
  post_id uuid not null references group_posts (id) on delete cascade,
  user_id uuid not null references profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (post_id, user_id)
);

alter table group_post_likes enable row level security;

drop policy if exists "group post likes readable" on group_post_likes;
drop policy if exists "like group post as self" on group_post_likes;
drop policy if exists "unlike group post as self" on group_post_likes;
drop policy if exists "room post likes readable by members" on group_post_likes;

create policy "room post likes readable by members" on group_post_likes
  for select to authenticated using (public.is_room_post_member(post_id));
create policy "like group post as self" on group_post_likes
  for insert to authenticated with check (user_id = auth.uid() and public.is_room_post_member(post_id));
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

drop policy if exists "group post comments readable" on group_post_comments;
drop policy if exists "comment group post as self" on group_post_comments;
drop policy if exists "delete own group post comments" on group_post_comments;
drop policy if exists "room post comments readable by members" on group_post_comments;

create policy "room post comments readable by members" on group_post_comments
  for select to authenticated using (public.is_room_post_member(post_id));
create policy "comment group post as self" on group_post_comments
  for insert to authenticated with check (author_id = auth.uid() and public.is_room_post_member(post_id));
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

-- Realtime only delivers DELETE events on RLS tables when the old row is
-- available for the policy check, which needs a full replica identity.
alter table groups replica identity full;
alter table group_members replica identity full;
alter table group_posts replica identity full;


-- ─── Reviews ─────────────────────────────────────────────────────────────────

create table if not exists reviews (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references profiles (id) on delete cascade,
  watch_id text not null references watch_catalog (slug) on delete cascade,
  rating int not null check (rating between 0 and 10),
  title text not null check (length(title) between 1 and 200),
  review text not null check (length(review) between 1 and 5000),
  photos jsonb not null default '[]',
  status text not null default 'published' check (status in ('published', 'removed')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists reviews_watch_idx on reviews (watch_id, created_at desc);
-- One review per user per watch (the editor UI assumes this).
create unique index if not exists reviews_user_watch_uidx on reviews (user_id, watch_id);

alter table reviews enable row level security;

create policy "reviews readable by signed-in" on reviews
  for select to authenticated using (true);
create policy "review as self" on reviews
  for insert to authenticated with check (user_id = auth.uid() and status = 'published');
create policy "update own reviews" on reviews
  for update to authenticated using (user_id = auth.uid());
create policy "delete own reviews" on reviews
  for delete to authenticated using (user_id = auth.uid());

create or replace function public.refresh_review_counts()
returns trigger
language plpgsql security definer set search_path = public
as $$
declare
  w text;
begin
  w := coalesce(new.watch_id, old.watch_id);
  update watch_catalog set
    review_count = (select count(*) from reviews where watch_id = w and status = 'published'),
    updated_at = now()
  where slug = w;
  return coalesce(new, old);
end;
$$;

drop trigger if exists reviews_ratings on reviews;
drop trigger if exists reviews_counts on reviews;
create trigger reviews_counts
  after insert or update or delete on reviews
  for each row execute function public.refresh_review_counts();

-- ─── Watch ratings (0..10) ───────────────────────────────────────────────────

create table if not exists watch_ratings (
  user_id uuid not null references profiles (id) on delete cascade,
  watch_id text not null references watch_catalog (slug) on delete cascade,
  rating int not null check (rating between 0 and 10),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, watch_id)
);

create index if not exists watch_ratings_watch_idx on watch_ratings (watch_id);

alter table watch_ratings enable row level security;

create policy "ratings readable by signed-in" on watch_ratings
  for select to authenticated using (true);

-- Only owners of the watch (it must be in their collection) may rate.
create policy "rate as collector" on watch_ratings
  for insert to authenticated
  with check (
    user_id = auth.uid()
    and exists (
      select 1 from collection_items
      where user_id = auth.uid() and watch_id = watch_ratings.watch_id
    )
  );

create policy "update own rating" on watch_ratings
  for update to authenticated using (user_id = auth.uid());

create policy "delete own rating" on watch_ratings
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
    rating_count = (select count(*) from watch_ratings where watch_id = w),
    rating_average = coalesce((select avg(rating) from watch_ratings where watch_id = w), 0),
    rating_distribution = (
      select jsonb_build_object(
        '0',  count(*) filter (where rating = 0),
        '1',  count(*) filter (where rating = 1),
        '2',  count(*) filter (where rating = 2),
        '3',  count(*) filter (where rating = 3),
        '4',  count(*) filter (where rating = 4),
        '5',  count(*) filter (where rating = 5),
        '6',  count(*) filter (where rating = 6),
        '7',  count(*) filter (where rating = 7),
        '8',  count(*) filter (where rating = 8),
        '9',  count(*) filter (where rating = 9),
        '10', count(*) filter (where rating = 10)
      )
      from watch_ratings where watch_id = w
    ),
    updated_at = now()
  where slug = w;
  return coalesce(new, old);
end;
$$;

drop trigger if exists watch_ratings_agg on watch_ratings;
create trigger watch_ratings_agg
  after insert or update or delete on watch_ratings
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

alter table community_photos enable row level security;

create policy "approved or own community photos readable" on community_photos
  for select to authenticated using (status = 'approved' or user_id = auth.uid());
create policy "submit community photo as self" on community_photos
  for insert to authenticated with check (user_id = auth.uid() and status = 'pending');

-- ─── Notifications ───────────────────────────────────────────────────────────

create table if not exists notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references profiles (id) on delete cascade,
  actor_id uuid not null references profiles (id) on delete cascade,
  type text not null check (type in ('follow', 'like', 'comment', 'room_join', 'room_like', 'room_comment')),
  post_id uuid references posts (id) on delete cascade,
  group_id uuid references groups (id) on delete cascade,
  group_post_id uuid references group_posts (id) on delete cascade,
  read_at timestamptz,
  created_at timestamptz not null default now(),
  check (user_id <> actor_id)
);

create index if not exists notifications_user_idx on notifications (user_id, created_at desc);
create index if not exists notifications_user_unread_idx on notifications (user_id) where read_at is null;

alter table notifications enable row level security;

drop policy if exists "own notifications readable" on notifications;
drop policy if exists "own notifications updatable" on notifications;
drop policy if exists "own notifications deletable" on notifications;

create policy "own notifications readable" on notifications
  for select to authenticated using (user_id = auth.uid());
create policy "own notifications updatable" on notifications
  for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "own notifications deletable" on notifications
  for delete to authenticated using (user_id = auth.uid());
-- Inserts are performed only by security-definer triggers below.

create or replace function public.notify_on_follow()
returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  if new.follower_id <> new.followee_id then
    insert into notifications (user_id, actor_id, type)
    values (new.followee_id, new.follower_id, 'follow');
  end if;
  return new;
end;
$$;

drop trigger if exists follows_notify on follows;
create trigger follows_notify
  after insert on follows
  for each row execute function public.notify_on_follow();

create or replace function public.notify_on_post_like()
returns trigger
language plpgsql security definer set search_path = public
as $$
declare
  author uuid;
begin
  select author_id into author from posts where id = new.post_id;
  if author is not null and author <> new.user_id then
    insert into notifications (user_id, actor_id, type, post_id)
    values (author, new.user_id, 'like', new.post_id);
  end if;
  return new;
end;
$$;

drop trigger if exists post_likes_notify on post_likes;
create trigger post_likes_notify
  after insert on post_likes
  for each row execute function public.notify_on_post_like();

create or replace function public.notify_on_post_comment()
returns trigger
language plpgsql security definer set search_path = public
as $$
declare
  author uuid;
begin
  select author_id into author from posts where id = new.post_id;
  if author is not null and author <> new.author_id then
    insert into notifications (user_id, actor_id, type, post_id)
    values (author, new.author_id, 'comment', new.post_id);
  end if;
  return new;
end;
$$;

drop trigger if exists post_comments_notify on post_comments;
create trigger post_comments_notify
  after insert on post_comments
  for each row execute function public.notify_on_post_comment();


create or replace function public.notify_on_room_join()
returns trigger
language plpgsql security definer set search_path = public
as $$
declare
  owner uuid;
begin
  select creator_id into owner from groups where id = new.group_id;
  if owner is not null and owner <> new.user_id then
    insert into notifications (user_id, actor_id, type, group_id)
    values (owner, new.user_id, 'room_join', new.group_id);
  end if;
  return new;
end;
$$;

drop trigger if exists group_members_notify on group_members;
create trigger group_members_notify
  after insert on group_members
  for each row execute function public.notify_on_room_join();

create or replace function public.notify_on_group_post_like()
returns trigger
language plpgsql security definer set search_path = public
as $$
declare
  author uuid;
  gid uuid;
begin
  select author_id, group_id into author, gid from group_posts where id = new.post_id;
  if author is not null and author <> new.user_id then
    insert into notifications (user_id, actor_id, type, group_id, group_post_id)
    values (author, new.user_id, 'room_like', gid, new.post_id);
  end if;
  return new;
end;
$$;

drop trigger if exists group_post_likes_notify on group_post_likes;
create trigger group_post_likes_notify
  after insert on group_post_likes
  for each row execute function public.notify_on_group_post_like();

create or replace function public.notify_on_group_post_comment()
returns trigger
language plpgsql security definer set search_path = public
as $$
declare
  author uuid;
  gid uuid;
begin
  select author_id, group_id into author, gid from group_posts where id = new.post_id;
  if author is not null and author <> new.author_id then
    insert into notifications (user_id, actor_id, type, group_id, group_post_id)
    values (author, new.author_id, 'room_comment', gid, new.post_id);
  end if;
  return new;
end;
$$;

drop trigger if exists group_post_comments_notify on group_post_comments;
create trigger group_post_comments_notify
  after insert on group_post_comments
  for each row execute function public.notify_on_group_post_comment();

-- ─── Push tokens ─────────────────────────────────────────────────────────────
-- Expo push tokens, one row per device. Delivered by the `push-notify` edge
-- function (see supabase/functions/push-notify), which is invoked by a
-- Database Webhook on every insert into `notifications`.

create table if not exists push_tokens (
  token text primary key,
  user_id uuid not null references profiles (id) on delete cascade,
  platform text not null default 'unknown',
  updated_at timestamptz not null default now()
);

create index if not exists push_tokens_user_idx on push_tokens (user_id);

alter table push_tokens enable row level security;

drop policy if exists "own push tokens readable" on push_tokens;
drop policy if exists "register own push token" on push_tokens;
drop policy if exists "update own push token" on push_tokens;
drop policy if exists "remove own push token" on push_tokens;

create policy "own push tokens readable" on push_tokens
  for select to authenticated using (user_id = auth.uid());
create policy "register own push token" on push_tokens
  for insert to authenticated with check (user_id = auth.uid());
create policy "update own push token" on push_tokens
  for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "remove own push token" on push_tokens
  for delete to authenticated using (user_id = auth.uid());

-- ─── Realtime ────────────────────────────────────────────────────────────────

alter publication supabase_realtime add table
  posts, post_likes, post_comments,
  groups, group_members, group_posts, group_post_likes, group_post_comments,
  collection_items, wishlist_items, user_collections, follows, notifications;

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
