-- Speeds up adding/removing a watch on the wishlist or the shelf.
--
-- Every insert/delete on wishlist_items or collection_items fires
-- refresh_watch_counts(), which recounts
--   count(distinct user_id) ... where watch_id = w
-- on BOTH tables. Until now neither table had an index on watch_id (only
-- (user_id, added_at)), so each recount scanned the whole table — a cost
-- that grows with every row anyone adds.
--
-- The trigger keeps recounting rather than doing +1/-1: neither table has a
-- unique (user_id, watch_id) constraint, and the counters mean "distinct
-- collectors", so an increment would drift. With these (watch_id, user_id)
-- indexes the recount is an index-only lookup of one watch's rows.
--
-- IMPORTANT: run this in the Supabase SQL editor; editing the file does not
-- change the live database. Idempotent: safe to run more than once.

create index if not exists wishlist_items_watch_user_idx
  on wishlist_items (watch_id, user_id);

create index if not exists collection_items_watch_user_idx
  on collection_items (watch_id, user_id);

-- Verification: both indexes should be listed.
select indexname from pg_indexes
where tablename in ('wishlist_items', 'collection_items')
  and indexname like '%watch_user_idx';
