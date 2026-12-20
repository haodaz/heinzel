-- Heinzel intake: request and attachment tables plus the private file bucket.
-- Run once in the Supabase SQL editor. Only the server (service role key) reads or writes;
-- row-level security is on with no policies, so the public anon/authenticated roles get nothing.

begin;

create table public.requests (
  id          uuid primary key default gen_random_uuid(),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  sender      text not null check (char_length(sender) between 1 and 60),
  text        text not null check (char_length(text) between 1 and 10000),
  language    text not null check (language in ('zh', 'en')),
  status      text not null default 'new'
              check (status in ('new', 'triaged', 'in_progress', 'done', 'needs_you')),
  status_note text check (status_note is null or char_length(status_note) <= 2000)
);

create index requests_created_at_idx on public.requests (created_at desc);

create table public.attachments (
  id           uuid primary key default gen_random_uuid(),
  request_id   uuid not null references public.requests (id) on delete cascade,
  created_at   timestamptz not null default now(),
  file_name    text not null check (char_length(file_name) between 1 and 255),
  kind         text not null check (kind in ('image', 'document', 'spreadsheet')),
  mime_type    text not null check (char_length(mime_type) between 1 and 255),
  size_bytes   integer not null check (size_bytes between 1 and 10485760),
  storage_path text not null unique
);

create index attachments_request_id_idx on public.attachments (request_id);

-- Keep updated_at current whenever the crew changes a request.
create function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create trigger requests_set_updated_at
before update on public.requests
for each row execute function public.set_updated_at();

-- Server-only access.
alter table public.requests enable row level security;
alter table public.attachments enable row level security;
revoke all on public.requests, public.attachments from anon, authenticated;
revoke execute on function public.set_updated_at() from public, anon, authenticated;

-- Private bucket for uploads: 10 MB per file, only the allowed file types.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'attachments',
  'attachments',
  false,
  10485760,
  array[
    'image/png',
    'image/jpeg',
    'image/webp',
    'image/gif',
    'application/pdf',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'text/markdown',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'text/csv'
  ]
)
on conflict (id) do update
set public = excluded.public,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

commit;
