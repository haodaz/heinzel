-- Heinzel: notifications for requesters and the crew's release decision. NOT RUN YET: run once in the Supabase
-- SQL editor, after 0003_accounts_and_threads.sql (users) and 0005_crew.sql (crew_steps).
--
-- notifications          one row whenever a request changes in a way its requester cares about. The night crew
--                        writes them; the intake shows them in the top bar and on the dashboard and sets read_at.
--                        id is derived by the crew from (request, event), so a repeated write after a restart is
--                        ignored (insert ... on conflict (id) do nothing).
--   kind                 question (triage asks for more), fixing (Claude Code started), preview (passed every check,
--                        waits for 好大壮's approval), released (live), needs_owner (with 好大壮), failed (not fixed
--                        tonight), answered (好大壮 replied in the thread), reverted (taken back after SonarQube on main).
--   user_id              the requester's account, or null for requests sent by name only (match by request).
--   link                 the live URL, the preview or the compare page, when there is one (https only).
--
-- requests.crew_release  the crew's release decision for the request, so intake can say it in words
--                        ("这个小修已经直接上线了" / "这个要等好大壮看过再上线"):
--                        { tier: 'auto' | 'approve', state: 'releasing' | 'released' | 'awaiting_approval' |
--                          'release_failed' | 'reverted', reasons: [..], branch, previewUrl, compareUrl, liveUrl,
--                          mergeSha, revertSha, sonar, at }. Null until a fix has passed the checker.
--
-- crew_steps.step        gains decide, release, sonar, revert and answer.
--
-- Only the server (service role key) reads or writes, like the other tables.

begin;

create table public.notifications (
  id         uuid primary key,
  user_id    uuid references public.users (id) on delete cascade,
  request_id uuid not null references public.requests (id) on delete cascade,
  kind       text not null
             check (kind in ('question', 'fixing', 'preview', 'released', 'needs_owner', 'failed', 'answered', 'reverted')),
  title_zh   text not null check (char_length(title_zh) between 1 and 200),
  title_en   text not null check (char_length(title_en) between 1 and 200),
  body_zh    text not null check (char_length(body_zh) between 1 and 2000),
  body_en    text not null check (char_length(body_en) between 1 and 2000),
  link       text check (link is null or (link ~ '^https://' and char_length(link) <= 500)),
  created_at timestamptz not null default now(),
  read_at    timestamptz
);

create index notifications_user_idx on public.notifications (user_id, created_at desc);
create index notifications_request_idx on public.notifications (request_id, created_at desc);
create index notifications_unread_idx on public.notifications (user_id) where read_at is null;

alter table public.requests
  add column crew_release jsonb check (crew_release is null or jsonb_typeof(crew_release) = 'object');

alter table public.crew_steps drop constraint if exists crew_steps_step_check;
alter table public.crew_steps
  add constraint crew_steps_step_check
  check (step in ('triage', 'brief', 'worktree', 'fix', 'push', 'check', 'decide', 'release', 'sonar', 'revert', 'answer', 'analyst', 'report'));

alter table public.notifications enable row level security;
revoke all on public.notifications from anon, authenticated;

commit;
