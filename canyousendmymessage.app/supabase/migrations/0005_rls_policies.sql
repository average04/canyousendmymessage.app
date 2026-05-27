-- supabase/migrations/0005_rls_policies.sql

-- Enable RLS on all tables.
alter table messages enable row level security;
alter table deliveries enable row level security;
alter table reports enable row level security;
alter table blocked_handles enable row level security;

-- messages: anon can read only approved rows.
create policy messages_anon_read_approved on messages
  for select
  to anon
  using (status = 'approved');

-- All writes/updates go through service-role (server only), which bypasses RLS.
-- So we add no insert/update/delete policies for anon/authenticated.

-- deliveries: anon cannot read or write directly. (Counts surface via the
-- messages.relay_click_count column.) All writes via service-role.

-- reports: anon cannot read or write directly. All writes via service-role.

-- blocked_handles: anon cannot read or write directly. All writes via service-role.
