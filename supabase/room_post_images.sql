-- Migration: room posts can carry a photo, and a photo-only post needs no text.
-- Run after rooms_migration.sql. Safe to re-run.

alter table group_posts drop constraint if exists group_posts_content_check;
alter table group_posts add constraint group_posts_content_check
  check (length(content) <= 500 and (length(content) >= 1 or image_url is not null));
