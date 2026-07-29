-- Fix: removing a watch from the collection/wishlist doesn't propagate to other
-- screens (Explore checkmark stays on) until app restart.
--
-- Root cause: Postgres logical replication (which Supabase Realtime rides on) only
-- includes the primary key of a deleted row in the DELETE change event by default
-- (REPLICA IDENTITY DEFAULT). The app's realtime subscriptions filter on
-- `user_id=eq.<uid>`, but `user_id` isn't present on a DEFAULT-identity DELETE event,
-- so the filter can never match and the client never learns a row was deleted.
-- INSERT/UPDATE events carry the full new row, which is why "add" always worked
-- while "remove" silently didn't.
--
-- This sets REPLICA IDENTITY FULL so DELETE events carry every column, letting the
-- existing user_id filter match. It also adds a proper unique index so a duplicate
-- add request can never create a second row for the same membership.

alter table collection_items replica identity full;
alter table wishlist_items replica identity full;

-- Remove any duplicate rows that may already exist (keep the most recently added
-- one per group) so the new unique indexes below don't fail to create.
delete from collection_items a using collection_items b
where a.user_id = b.user_id
  and a.watch_id = b.watch_id
  and coalesce(a.collection_id, '00000000-0000-0000-0000-000000000000'::uuid)
    = coalesce(b.collection_id, '00000000-0000-0000-0000-000000000000'::uuid)
  and (a.added_at, a.id) < (b.added_at, b.id);

delete from wishlist_items a using wishlist_items b
where a.user_id = b.user_id
  and a.watch_id = b.watch_id
  and (a.added_at, a.id) < (b.added_at, b.id);

-- A user may legitimately have the same watch in several custom collections
-- (each a separate row with a different collection_id), but never twice in the
-- *same* collection_id (including "uncategorized", i.e. collection_id is null).
-- coalesce() folds null into a sentinel so nulls collide for uniqueness purposes
-- instead of Postgres' default "every NULL is distinct" behavior.
create unique index if not exists collection_items_user_watch_collection_uidx
  on collection_items (user_id, watch_id, coalesce(collection_id, '00000000-0000-0000-0000-000000000000'::uuid));

-- Wishlist has no sub-collections — one row per (user, watch) is the whole rule.
create unique index if not exists wishlist_items_user_watch_uidx
  on wishlist_items (user_id, watch_id);

-- Verification
select conname, contype from pg_constraint where conrelid = 'collection_items'::regclass;
select indexname from pg_indexes where tablename in ('collection_items', 'wishlist_items');
select relreplident from pg_class where relname in ('collection_items', 'wishlist_items');
