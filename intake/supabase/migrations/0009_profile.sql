-- Heinzel intake: the profile page's own fields. NOT RUN YET: run once in the Supabase SQL editor, after
-- 0003_accounts_and_threads.sql (users). The app feature-detects the columns: until they exist the profile stays on
-- the visitor's device (GET /api/profile answers { stored: "device" }).
--
-- users.about   what the visitor works on, in their words (at most 120 characters, saved automatically).
-- users.prefs   { notify: { questions, progress, released, decisions, problems: boolean }, locale: 'zh' | 'en' }:
--               which notifications they want and the language for receipts and notices.
--
-- Only the server (service role key) reads or writes, like the other tables.

begin;

alter table public.users
  add column about text check (about is null or char_length(about) <= 120),
  add column prefs jsonb check (prefs is null or jsonb_typeof(prefs) = 'object');

commit;
