-- Defensive fix for Community Photos collapsing to a single photo per watch.
--
-- Root cause this targets: any unique index/constraint on community_photos
-- that restricts to one row per watch_id, or one row per (user_id, watch_id)
-- pair, would make a second, genuinely different photo for the same watch
-- fail to insert (or, if code ever "handles" that conflict by silently
-- returning the pre-existing row, appear to make the new upload vanish).
-- Multiple independent community_photos rows must be allowed per watch, and
-- per user+watch — only an exact repeat of the same (user_id, watch_id,
-- image_url) triple should ever be deduped.
--
-- This migration does NOT assume it knows what's currently live — it
-- inspects pg_constraint/pg_index directly and drops anything on this table
-- that isn't the correct 3-column shape, then (re-)creates the correct one.
-- Idempotent: safe to run any number of times, in any order relative to
-- supabase/community_photos_sync.sql (which also creates this same index).
--
-- IMPORTANT: this file only takes effect once you run it against your actual
-- Supabase project's SQL editor — editing this file, or schema.sql, has no
-- effect on the live database by itself.

do $$
declare
  con record;
begin
  -- Drop any unique constraint (PRIMARY KEY excluded) on community_photos
  -- whose column set is not exactly {user_id, watch_id, image_url}.
  for con in
    select c.conname, c.contype,
      array(
        select a.attname
        from unnest(c.conkey) as k(attnum)
        join pg_attribute a on a.attrelid = c.conrelid and a.attnum = k.attnum
        order by a.attname
      ) as cols
    from pg_constraint c
    where c.conrelid = 'community_photos'::regclass
      and c.contype in ('u', 'p')
  loop
    if con.contype = 'u' and con.cols <> array['image_url', 'user_id', 'watch_id']::name[] then
      raise notice 'Dropping incorrect unique constraint % on community_photos (columns: %)', con.conname, con.cols;
      execute format('alter table community_photos drop constraint %I', con.conname);
    end if;
  end loop;
end $$;

do $$
declare
  idx record;
begin
  -- Same check for plain unique indexes not backing a named constraint
  -- (constraints show up in pg_index too, but this catches indexes created
  -- directly via `create unique index`, which is how this app's own
  -- migrations define it).
  for idx in
    select i.relname as indexname,
      array(
        select a.attname
        from unnest(ix.indkey) with ordinality as k(attnum, ord)
        join pg_attribute a on a.attrelid = ix.indrelid and a.attnum = k.attnum
        order by a.attname
      ) as cols
    from pg_index ix
    join pg_class i on i.oid = ix.indexrelid
    where ix.indrelid = 'community_photos'::regclass
      and ix.indisunique
      and not ix.indisprimary
  loop
    if idx.cols <> array['image_url', 'user_id', 'watch_id']::name[] then
      raise notice 'Dropping incorrect unique index % on community_photos (columns: %)', idx.indexname, idx.cols;
      execute format('drop index if exists %I', idx.indexname);
    end if;
  end loop;
end $$;

-- The one and only unique index this table should have: a genuinely
-- different photo (different image_url) from the same user for the same
-- watch is always a new row; only re-submitting the exact same image_url is
-- a no-op.
create unique index if not exists community_photos_user_watch_image_uidx
  on community_photos (user_id, watch_id, image_url);

-- Verification — confirm exactly one unique index remains, with the correct
-- 3-column shape, plus a live count of photos per watch so you can compare
-- against what Watch Detail shows.
select
  i.relname as indexname,
  array(
    select a.attname
    from unnest(ix.indkey) with ordinality as k(attnum, ord)
    join pg_attribute a on a.attrelid = ix.indrelid and a.attnum = k.attnum
    order by k.ord
  ) as columns
from pg_index ix
join pg_class i on i.oid = ix.indexrelid
where ix.indrelid = 'community_photos'::regclass and ix.indisunique;

select watch_id, count(*) as total_rows, count(*) filter (where status = 'approved') as approved_rows
from community_photos
group by watch_id
order by total_rows desc
limit 20;
