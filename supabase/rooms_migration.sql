-- Migration: private rooms, room notifications, push tokens, one-review-per-watch.
-- For projects that already ran an earlier schema.sql. Fresh projects: run
-- schema.sql instead. Safe to re-run.

-- ── groups: private by default + invite codes ────────────────────────────────
alter table groups drop constraint if exists groups_visibility_check;
alter table groups alter column visibility set default 'private';
alter table groups add constraint groups_visibility_check check (visibility in ('public', 'private'));
alter table groups add column if not exists invite_code text;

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
  content text not null check (length(content) between 1 and 500),
  image_url text,
  likes_count int not null default 0,
  comments_count int not null default 0,
  created_at timestamptz not null default now()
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


-- Backfill codes for pre-existing groups, then enforce not null + unique.
update groups set invite_code = public.generate_room_code() where invite_code is null;
alter table groups alter column invite_code set not null;
create unique index if not exists groups_invite_code_key on groups (invite_code);

-- ── reviews ──────────────────────────────────────────────────────────────────
create unique index if not exists reviews_user_watch_uidx on reviews (user_id, watch_id);

-- ── notifications: created if missing, then widened for room events ──────────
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

alter table notifications drop constraint if exists notifications_type_check;
alter table notifications add constraint notifications_type_check
  check (type in ('follow', 'like', 'comment', 'room_join', 'room_like', 'room_comment'));
alter table notifications add column if not exists group_id uuid references groups (id) on delete cascade;
alter table notifications add column if not exists group_post_id uuid references group_posts (id) on delete cascade;

-- Realtime (no-op if the table is already in the publication).
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'notifications'
  ) then
    alter publication supabase_realtime add table notifications;
  end if;
end $$;
