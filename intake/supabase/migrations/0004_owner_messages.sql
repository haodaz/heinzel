-- Heinzel intake: messages for the Product Creator, two more work statuses, and logins apart from display names.
-- NOT RUN YET: run once in the Supabase SQL editor (after 0003, which has run). Until it runs, the app keeps
-- working: a message is stored as an ordinary request with a "—— 类型 / Kind: message" note at the end of its
-- text, nobody sets the new statuses yet, and accounts register and sign in with their name as before.
--
-- requests.kind  'request' (a request about a product, the default) or 'message' (left with the reception bell
--                for 好大壮: a new idea, a question, "please handle X"; project_id is 'heinzel' or 'other').
-- requests.status  adds 'fixing' and 'checking', so the night crew can say a request is at the fixer's bench or
--                  under inspection (the project board has a column for each).
-- users.login        what an account signs in with (an email address, or 3–40 letters, digits and ._-, checked by
--                    the app), unique ignoring case, never shown to others. Existing accounts get their name.
-- users.display_name what we call the person in greetings, cards, receipts and on the board. Existing accounts get
--                    their name. users.name keeps the display name for older code and no longer has to be unique.
--
-- Only the server (service role key) reads or writes, like the other tables.

begin;

alter table public.requests
  add column kind text not null default 'request' check (kind in ('request', 'message'));

create index requests_kind_idx on public.requests (kind);

alter table public.requests drop constraint if exists requests_status_check;
alter table public.requests
  add constraint requests_status_check
  check (status in ('new', 'triaged', 'fixing', 'in_progress', 'checking', 'done', 'needs_you'));

alter table public.users
  add column login text,
  add column display_name text;

update public.users set login = lower(name), display_name = name where login is null;

alter table public.users
  alter column login set not null,
  alter column display_name set not null,
  add constraint users_login_length check (char_length(login) between 1 and 100),
  add constraint users_display_name_length check (char_length(display_name) between 1 and 60);

create unique index users_login_lower_idx on public.users (lower(login));

-- two people may be called the same; only logins must differ
drop index if exists public.users_name_lower_idx;

commit;
