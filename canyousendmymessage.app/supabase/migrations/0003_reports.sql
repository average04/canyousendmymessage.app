-- supabase/migrations/0003_reports.sql

create type report_status as enum ('open', 'resolved');

create table reports (
  id uuid primary key default gen_random_uuid(),
  message_id uuid not null references messages(id) on delete cascade,
  reporter_ip_hash text not null,
  reason text,
  status report_status not null default 'open',
  created_at timestamptz not null default now(),
  resolved_at timestamptz
);

create index reports_status_created_idx on reports (status, created_at desc);
create index reports_message_idx on reports (message_id);
create index reports_reporter_idx on reports (reporter_ip_hash, created_at);
