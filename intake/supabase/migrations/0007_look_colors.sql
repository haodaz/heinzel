-- Heinzel intake: the colours a visitor picked in the avatar editor. NOT RUN YET (may still be pending): run once in
-- the Supabase SQL editor, after 0003_accounts_and_threads.sql (users). The app feature-detects the column: until it
-- exists the colours stay on the visitor's device (PATCH /api/account answers { colors: "device" }).
--
-- users.look_colors   part -> swatch name, e.g. {"hair": "Ember", "outfit": "River"} (names from
--                     intake/public/world/appearance/palette.json); null keeps the sheet's own colours.
--
-- Only the server (service role key) reads or writes, like the other tables.

begin;

alter table public.users
  add column look_colors jsonb check (look_colors is null or jsonb_typeof(look_colors) = 'object');

commit;
