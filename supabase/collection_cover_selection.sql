-- Adds per-user Community Photo cover selection to collection_items.
--
-- This is intentionally separate from the existing `cover_photo_id` column,
-- which already picks a cover from the item's own PRIVATE `photos` jsonb
-- array (photos only the owner uploaded). `selected_community_photo_id`
-- instead points at a row in the shared `community_photos` table — any
-- approved photo of this watch, contributed by any user, that THIS owner has
-- chosen to display as their own collection's cover for it.
--
-- Storing the id (not a copied URL) means the cover always reflects the
-- live community_photos row and is trivially verifiable against watch_id.
--
-- IMPORTANT: this file only takes effect once you run it against your actual
-- Supabase project's SQL editor — editing this file has no effect on the
-- live database by itself. Idempotent: safe to run any number of times.

alter table collection_items
  add column if not exists selected_community_photo_id uuid references community_photos (id) on delete set null;

create index if not exists collection_items_selected_photo_idx
  on collection_items (selected_community_photo_id);

-- Verification
select column_name, data_type
from information_schema.columns
where table_name = 'collection_items' and column_name = 'selected_community_photo_id';
