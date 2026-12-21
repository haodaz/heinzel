-- Heinzel intake: a short, human-friendly request number (shown as HZ-0007 on receipts).
-- Already run in the Supabase SQL editor on 2026-12-20. The database assigns the number;
-- the app only reads it and never writes it.

alter table public.requests
  add column request_number bigint generated always as identity unique;
