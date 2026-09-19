-- content_reports: the moderation queue. A signed-in user reports a post,
-- community photo, comment or another user; a reviewer looks at rows here
-- out of band and acts on them (hide, remove, ban) via existing tables.
--
-- Deliberately simple:
--   - one row per report (no dedup on repeated reports of the same target;
--     volume is a signal),
--   - RLS lets a user insert their own reports and read only their own,
--   - admins query with the service role.

create table if not exists content_reports (
  id uuid primary key default gen_random_uuid(),
  reporter_uid uuid not null references auth.users(id) on delete cascade,
  target_kind text not null check (target_kind in ('post', 'community_photo', 'comment', 'user')),
  target_id text not null,
  reason text,
  created_at timestamptz not null default now(),
  resolved_at timestamptz,
  resolved_by uuid references auth.users(id) on delete set null,
  resolution text
);

create index if not exists content_reports_target_idx
  on content_reports (target_kind, target_id);
create index if not exists content_reports_open_idx
  on content_reports (created_at desc)
  where resolved_at is null;

alter table content_reports enable row level security;

drop policy if exists content_reports_insert_own on content_reports;
create policy content_reports_insert_own
  on content_reports for insert
  with check (auth.uid() = reporter_uid);

drop policy if exists content_reports_select_own on content_reports;
create policy content_reports_select_own
  on content_reports for select
  using (auth.uid() = reporter_uid);
