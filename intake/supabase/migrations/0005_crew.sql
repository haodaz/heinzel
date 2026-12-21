-- Heinzel night crew: crew state and two more request statuses. NOT RUN YET: run once in the Supabase SQL editor.
-- Until it runs, the crew keeps its state in crew/state/crew-state.json and writes 'in_progress' where it would
-- write 'fixing' or 'checking'.
--
-- crew_runs     one row per night run (a resumed run keeps its row).
-- crew_steps    one row per step of a request (or of the night: analyst, report). Written as 'started' before the
--               work and 'done' after it, before the next step starts; a restart skips 'done' rows and runs a
--               'started' one again. id = '<request id or run id>:<step>:<attempt>'.
-- crew_reports  the morning report of a run: insight brief and report as JSON, plus the bilingual markdown.
-- requests.status gains 'fixing' (Claude Code is working on it) and 'checking' (lint, typecheck, tests, review).
--
-- Only the server (service role key) reads or writes, like the other tables.

begin;

alter table public.requests drop constraint if exists requests_status_check;
alter table public.requests
  add constraint requests_status_check
  check (status in ('new', 'triaged', 'in_progress', 'fixing', 'checking', 'done', 'needs_you'));

create table public.crew_runs (
  id         text primary key check (char_length(id) between 1 and 80),
  night      date not null,
  status     text not null check (status in ('running', 'finished')),
  started_at timestamptz not null,
  ends_at    timestamptz not null,
  ended_at   timestamptz,
  budget_usd numeric(10, 4) not null check (budget_usd >= 0),
  mode       text not null check (char_length(mode) <= 300)
);

create index crew_runs_status_idx on public.crew_runs (status, started_at desc);

create table public.crew_steps (
  id             text primary key check (char_length(id) between 1 and 200),
  run_id         text not null references public.crew_runs (id) on delete cascade,
  request_id     uuid references public.requests (id) on delete cascade,
  request_number bigint,
  agent          text not null check (agent in ('triage', 'dispatcher', 'fixer', 'checker', 'analyst', 'reporter', 'crew')),
  step           text not null check (step in ('triage', 'brief', 'worktree', 'fix', 'push', 'check', 'analyst', 'report')),
  attempt        integer not null check (attempt between 1 and 10),
  status         text not null check (status in ('started', 'done', 'failed')),
  started_at     timestamptz not null,
  ended_at       timestamptz,
  summary        text check (summary is null or char_length(summary) <= 2000),
  output         jsonb,
  cost_usd       numeric(12, 6) not null default 0 check (cost_usd >= 0)
);

create index crew_steps_run_idx on public.crew_steps (run_id, started_at);
create index crew_steps_request_idx on public.crew_steps (request_id, step, attempt);

create table public.crew_reports (
  run_id     text primary key references public.crew_runs (id) on delete cascade,
  created_at timestamptz not null default now(),
  insight    jsonb not null,
  report     jsonb not null,
  markdown   text not null
);

alter table public.crew_runs enable row level security;
alter table public.crew_steps enable row level security;
alter table public.crew_reports enable row level security;
revoke all on public.crew_runs, public.crew_steps, public.crew_reports from anon, authenticated;

commit;
