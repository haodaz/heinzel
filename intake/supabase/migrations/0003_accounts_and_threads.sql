-- Heinzel intake: simple accounts, follow-up threads and the product of each request. NOT RUN YET: run once in
-- the Supabase SQL editor. Until it runs, the app keeps working in name-only mode (it detects the missing tables
-- and columns): follow-up answers and the chosen product are appended to the request text as notes, and nobody
-- can register an account.
--
-- users            name + password accounts (no email); the password is hashed with scrypt and a per-user salt
--                  in the app, the database only stores the hash.
-- requests.user_id who sent a request (null for requests from before accounts, which stay in the full list).
-- request_messages the thread under a request: follow-up questions the crew asked and the visitor's answers.
-- requests.project_id     which product the request is about (an id from intake/lib/projects.ts, e.g. 'notice';
--                         'other' when not sure; null for requests from before projects). No foreign key: the
--                         registry lives in code, so a new product needs no migration.
-- requests.project_source 'guessed' (the receptionist's guess, accepted) or 'picked' (chosen by the visitor).
--
-- Only the server (service role key) reads or writes, like the other tables.

begin;

create table public.users (
  id            uuid primary key default gen_random_uuid(),
  created_at    timestamptz not null default now(),
  name          text not null check (char_length(name) between 1 and 60),
  password_hash text not null check (char_length(password_hash) between 32 and 512),
  password_salt text not null check (char_length(password_salt) between 16 and 128),
  look          text check (look is null or look in ('visitor_1', 'visitor_2', 'visitor_3', 'visitor_4'))
);

-- Names are unique ignoring case (and surrounding spaces, which the app trims).
create unique index users_name_lower_idx on public.users (lower(name));

alter table public.requests
  add column user_id uuid references public.users (id) on delete set null;

create index requests_user_id_idx on public.requests (user_id);

alter table public.requests
  add column project_id text check (project_id is null or project_id ~ '^[a-z0-9-]{1,40}$'),
  add column project_source text check (project_source is null or project_source in ('guessed', 'picked'));

create index requests_project_id_idx on public.requests (project_id);

create table public.request_messages (
  id         uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.requests (id) on delete cascade,
  created_at timestamptz not null default now(),
  author     text not null check (char_length(author) between 1 and 60),
  -- who asked the follow-up (fixer, analyst, ...), or 'visitor' for a free note
  asked_by   text not null check (char_length(asked_by) between 1 and 30),
  question   text check (question is null or char_length(question) <= 1000),
  body       text not null check (char_length(body) between 1 and 5000)
);

create index request_messages_request_id_idx on public.request_messages (request_id, created_at);

alter table public.users enable row level security;
alter table public.request_messages enable row level security;
revoke all on public.users, public.request_messages from anon, authenticated;

commit;
