-- Each collector picks how their shelf is presented (grid, orbit or
-- showcase). The choice lives on the profile, so everyone who visits sees
-- the shelf the way its owner set it. Showcase is the default.
--
-- IMPORTANT: run this in the Supabase SQL editor; editing the file does not
-- change the live database. Idempotent: safe to run more than once.

alter table public.profiles
  add column if not exists shelf_view text not null default 'showcase';

alter table public.profiles drop constraint if exists profiles_shelf_view_check;
alter table public.profiles
  add constraint profiles_shelf_view_check check (shelf_view in ('grid', 'orbital', 'showcase'));

-- profiles uses column-level UPDATE grants (security_hardening.sql); the
-- owner may change this one too. Row access is still "update own profile".
grant update (shelf_view) on public.profiles to authenticated;

-- Verification
select column_name, column_default from information_schema.columns
where table_schema = 'public' and table_name = 'profiles' and column_name = 'shelf_view';
