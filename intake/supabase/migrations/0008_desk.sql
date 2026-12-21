-- Heinzel intake: the request desk's conversations. NOT RUN YET: run once in the Supabase SQL editor, after
-- 0003_accounts_and_threads.sql (users). Until it runs, /desk keeps a visitor's recent conversations on their device
-- (GET /api/desk/history answers { available: false }).
--
-- desk_messages   one row per chat message at the desk (/desk), for signed-in visitors.
--   conversation_id  groups the messages of one conversation (made in the browser, a uuid).
--   role             'user' (the visitor) or 'assistant' (the reception elf).
--   body             the message text.
--   card             the ticket card or receipt shown with the message (JSON), or null.
--
-- Only the server (service role key) reads or writes, like the other tables.

begin;

create table public.desk_messages (
  id              uuid primary key default gen_random_uuid(),
  conversation_id uuid not null,
  user_id         uuid not null references public.users (id) on delete cascade,
  created_at      timestamptz not null default now(),
  role            text not null check (role in ('user', 'assistant')),
  body            text not null check (char_length(body) between 1 and 6000),
  card            jsonb check (card is null or jsonb_typeof(card) = 'object')
);

create index desk_messages_user_idx on public.desk_messages (user_id, created_at desc);
create index desk_messages_conversation_idx on public.desk_messages (conversation_id, created_at);

alter table public.desk_messages enable row level security;
revoke all on public.desk_messages from anon, authenticated;

commit;
