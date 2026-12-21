-- Heinzel intake: messages for the Product Creator and two more work statuses. NOT RUN YET: run once in the
-- Supabase SQL editor (after 0003; it does not depend on it). Until it runs, the app keeps working: a message is
-- stored as an ordinary request with a "—— 类型 / Kind: message" note at the end of its text, and nobody sets the
-- new statuses yet.
--
-- requests.kind  'request' (a request about a product, the default) or 'message' (left with the reception bell
--                for 好大壮: a new idea, a question, "please handle X"; project_id is 'heinzel' or 'other').
-- requests.status  adds 'fixing' and 'checking', so the night crew can say a request is at the fixer's bench or
--                  under inspection (the project board has a column for each).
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

commit;
