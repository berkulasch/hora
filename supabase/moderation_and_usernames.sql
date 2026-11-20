-- Moderation + permanent usernames.
-- Run once in the Supabase SQL editor, after schema.sql, rooms_migration.sql,
-- content_reports.sql and security_hardening.sql. Safe to re-run.
--
-- What it does:
--   1. blocked_terms + contains_blocked_term(): a word filter (English and
--      Turkish starter list; add rows to extend it).
--   2. Triggers that reject offensive text in usernames, bios, posts,
--      comments, reviews, room and shelf names.
--   3. Usernames are permanent: once chosen they can't be changed.
--   4. username_available(): the sign-up form checks a name before creating
--      the account, so nobody is silently given "name_a1b2c3".
--   5. Bans: profiles.banned_at, ban_user()/unban_user() for admins, and
--      restrictive RLS so a banned account can't post, comment or upload.

-- ─── 1. Word filter ─────────────────────────────────────────────────────────

create table if not exists blocked_terms (
  term text primary key,                 -- lowercase, a-z only (see normalize)
  -- false: only matches as a whole word ("cock" won't hit "peacock").
  -- true: also matches inside words/usernames ("xfuckx").
  match_anywhere boolean not null default false
);

alter table blocked_terms enable row level security;
-- No policies: clients can't read or edit the list.

insert into blocked_terms (term, match_anywhere) values
  -- English
  ('fuck', true), ('fucker', true), ('fucking', true), ('motherfucker', true),
  ('shit', false), ('bullshit', true), ('bitch', true), ('bastard', true),
  ('cunt', false), ('dick', false), ('dickhead', true), ('cock', false),
  ('pussy', false), ('asshole', true), ('slut', true), ('whore', true),
  ('retard', true), ('faggot', true), ('fag', false), ('nigger', true),
  ('nigga', true), ('kike', false), ('spic', false), ('chink', false),
  ('twat', false), ('wanker', true), ('prick', false), ('rape', false),
  ('nazi', false), ('hitler', true), ('porn', false), ('porno', false),
  ('nude', false), ('nudes', false), ('penis', false), ('vagina', true),
  -- Turkish (normalized: ç→c ğ→g ı→i ö→o ş→s ü→u)
  ('amk', false), ('aq', false), ('orospu', true), ('sik', false),
  ('sikik', true), ('sikerim', true), ('siktir', true), ('sikeyim', true),
  ('yarrak', true), ('yarak', false), ('amcik', true), ('ibne', false),
  ('kahpe', true), ('pezevenk', true), ('gavat', true), ('kaltak', true),
  ('serefsiz', true), ('gerizekali', true), ('salak', false), ('aptal', false),
  ('dangalak', true), ('yavsak', true), ('pust', false), ('surtuk', true),
  ('anani', false)
on conflict (term) do nothing;

-- Lowercase, fold Turkish letters and common look-alikes (0→o, 1→i, $→s …),
-- turn everything else into spaces and collapse repeated letters
-- ("fuuuck" → "fuck"). Terms are compared in the same collapsed form.
create or replace function public.moderation_normalize(t text)
returns text
language sql immutable
as $$
  select regexp_replace(
    regexp_replace(
      translate(lower(coalesce(t, '')), 'çğıöşüâîû013457@$!', 'cgiosuaiuoieastasi'),
      '[^a-z]+', ' ', 'g'),
    '([a-z])\1+', '\1', 'g');
$$;

create or replace function public.contains_blocked_term(t text)
returns boolean
language plpgsql stable security definer set search_path = public
as $$
declare
  words text;
  squashed text;
begin
  if t is null or btrim(t) = '' then
    return false;
  end if;
  words := ' ' || moderation_normalize(t) || ' ';
  squashed := replace(words, ' ', '');
  return exists (
    select 1
    from blocked_terms b, lateral (select moderation_normalize(b.term) as nt) n
    where position(' ' || n.nt || ' ' in words) > 0
       or (b.match_anywhere and position(n.nt in squashed) > 0)
  );
end;
$$;

-- ─── 2. Reject offensive text on write ──────────────────────────────────────

-- Generic trigger: TG_ARGV lists the text columns to check.
create or replace function public.reject_blocked_text()
returns trigger
language plpgsql security definer set search_path = public
as $$
declare
  col text;
  row_json jsonb := to_jsonb(new);
begin
  foreach col in array TG_ARGV loop
    if contains_blocked_term(row_json ->> col) then
      raise exception using
        errcode = 'P0001',
        message = 'That contains language that isn''t allowed on Hora. Insults and offensive words get accounts banned.';
    end if;
  end loop;
  return new;
end;
$$;

do $$
declare
  spec record;
begin
  for spec in
    select * from (values
      ('profiles',            array['username', 'display_name', 'bio', 'location']),
      ('posts',               array['content']),
      ('post_comments',       array['content']),
      ('group_posts',         array['content']),
      ('group_post_comments', array['content']),
      ('reviews',             array['title', 'review']),
      ('groups',              array['name', 'description']),
      ('user_collections',    array['name', 'description'])
    ) as s(tbl, cols)
  loop
    if to_regclass('public.' || spec.tbl) is not null then
      execute format('drop trigger if exists reject_blocked_text on public.%I', spec.tbl);
      execute format(
        'create trigger reject_blocked_text before insert or update on public.%I
           for each row execute function public.reject_blocked_text(%s)',
        spec.tbl,
        (select string_agg(quote_literal(c), ', ') from unnest(spec.cols) c)
      );
    end if;
  end loop;
end;
$$;

-- ─── 3. Permanent usernames ─────────────────────────────────────────────────

alter table profiles add column if not exists username_locked boolean not null default false;
alter table profiles add column if not exists banned_at timestamptz;
alter table profiles add column if not exists ban_reason text;

-- Everyone who already has a username keeps it for good.
update profiles set username_locked = true where username <> '' and not username_locked;

-- Clients may still only write these columns (re-asserted from
-- security_hardening.sql); username_locked / banned_at are server-only.
revoke insert, update on profiles from anon, authenticated;
grant insert (id, username, display_name, photo_url, bio, location) on profiles to authenticated;
grant update (username, display_name, photo_url, bio, location) on profiles to authenticated;

create or replace function public.guard_username_change()
returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  -- Only app users are restricted; the dashboard / service role can fix names.
  if coalesce(auth.role(), '') <> 'authenticated' then
    return new;
  end if;
  if new.username is distinct from old.username then
    if old.username_locked then
      raise exception using errcode = 'P0001', message = 'Your username is permanent and can''t be changed.';
    end if;
    if new.username !~ '^[a-z0-9_]{3,20}$' then
      raise exception using errcode = 'P0001',
        message = 'Usernames are 3–20 characters: lowercase letters, numbers and _.';
    end if;
    new.username_locked := true;
  end if;
  return new;
end;
$$;

drop trigger if exists guard_username_change on profiles;
create trigger guard_username_change before update on profiles
  for each row execute function public.guard_username_change();

-- Sign-up form check. Returns 'ok', 'invalid', 'taken' or 'blocked'.
create or replace function public.username_available(name text)
returns text
language plpgsql stable security definer set search_path = public
as $$
declare
  n text := lower(btrim(coalesce(name, '')));
begin
  if n !~ '^[a-z0-9_]{3,20}$' then return 'invalid'; end if;
  if contains_blocked_term(n) then return 'blocked'; end if;
  if exists (select 1 from profiles where lower(username) = n) then return 'taken'; end if;
  return 'ok';
end;
$$;

revoke all on function public.username_available(text) from public;
grant execute on function public.username_available(text) to anon, authenticated;

-- Sign-up: use the username the person chose (sent as metadata "username")
-- and lock it. Without a usable choice, generate one they may set once later.
create or replace function public.handle_new_user()
returns trigger
language plpgsql security definer set search_path = public
as $$
declare
  chosen text := lower(btrim(coalesce(new.raw_user_meta_data ->> 'username', '')));
  fallback text;
  uname text;
  locked boolean := false;
begin
  if username_available(chosen) = 'ok' then
    uname := chosen;
    locked := true;
  else
    fallback := coalesce(
      nullif(btrim(new.raw_user_meta_data ->> 'display_name'), ''),
      nullif(split_part(coalesce(new.email, ''), '@', 1), ''),
      'collector'
    );
    uname := lower(regexp_replace(fallback, '[^a-zA-Z0-9_]', '_', 'g'));
    if contains_blocked_term(uname) then
      uname := 'collector';
    end if;
    if exists (select 1 from profiles where lower(username) = uname) then
      uname := uname || '_' || substr(replace(new.id::text, '-', ''), 1, 6);
    end if;
  end if;

  insert into profiles (id, username, display_name, username_locked)
  values (new.id, uname, uname, locked)
  on conflict (id) do nothing;
  return new;
end;
$$;

-- ─── 4. Login by username ───────────────────────────────────────────────────
-- Handled by the `username-sign-in` Edge Function (looks up the email with the
-- service role, so emails are never exposed to clients).

-- ─── 5. Bans ────────────────────────────────────────────────────────────────

create or replace function public.is_banned(uid uuid)
returns boolean
language sql stable security definer set search_path = public
as $$
  select coalesce((select banned_at is not null from profiles where id = uid), false);
$$;

-- Restrictive policies are ANDed with the existing permissive ones: a banned
-- account can't create or edit anything, even with a still-valid token.
do $$
declare
  tbl text;
begin
  foreach tbl in array array[
    'posts', 'post_comments', 'post_likes', 'group_posts', 'group_post_comments',
    'group_post_likes', 'reviews', 'watch_ratings', 'community_photos', 'groups',
    'group_members', 'follows', 'collection_items', 'wishlist_items',
    'user_collections', 'profiles'
  ] loop
    if to_regclass('public.' || tbl) is not null then
      execute format('drop policy if exists "banned users cannot insert" on public.%I', tbl);
      execute format(
        'create policy "banned users cannot insert" on public.%I as restrictive
           for insert to authenticated with check (not public.is_banned(auth.uid()))', tbl);
      execute format('drop policy if exists "banned users cannot update" on public.%I', tbl);
      execute format(
        'create policy "banned users cannot update" on public.%I as restrictive
           for update to authenticated using (not public.is_banned(auth.uid()))', tbl);
    end if;
  end loop;
end;
$$;

drop policy if exists "banned users cannot upload" on storage.objects;
create policy "banned users cannot upload" on storage.objects as restrictive
  for insert to authenticated with check (not public.is_banned(auth.uid()));

-- Admin only (SQL editor / service role):
--   select ban_user('<user uuid>', 'Insulting comments');
-- Blocks sign-in, ends their sessions, deletes their posts and comments,
-- hides their reviews and rejects their community photos.
create or replace function public.ban_user(target uuid, reason text default null)
returns void
language plpgsql security definer set search_path = public, auth
as $$
begin
  update public.profiles set banned_at = now(), ban_reason = reason where id = target;
  update auth.users set banned_until = 'infinity' where id = target;
  delete from auth.sessions where user_id = target;

  delete from public.posts where author_id = target;
  delete from public.post_comments where author_id = target;
  if to_regclass('public.group_posts') is not null then
    delete from public.group_posts where author_id = target;
  end if;
  if to_regclass('public.group_post_comments') is not null then
    delete from public.group_post_comments where author_id = target;
  end if;
  update public.reviews set status = 'removed' where user_id = target;
  update public.community_photos set status = 'rejected' where user_id = target;
end;
$$;

create or replace function public.unban_user(target uuid)
returns void
language plpgsql security definer set search_path = public, auth
as $$
begin
  update public.profiles set banned_at = null, ban_reason = null where id = target;
  update auth.users set banned_until = null where id = target;
end;
$$;

revoke all on function public.ban_user(uuid, text) from public, anon, authenticated;
revoke all on function public.unban_user(uuid) from public, anon, authenticated;

-- Make the API see the new functions (username_available, …) right away;
-- without this, calls fail with "Could not find the function … in the
-- schema cache" until Supabase refreshes on its own.
notify pgrst, 'reload schema';
