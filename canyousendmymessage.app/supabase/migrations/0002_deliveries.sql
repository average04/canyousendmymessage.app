-- supabase/migrations/0002_deliveries.sql

create table deliveries (
  id uuid primary key default gen_random_uuid(),
  message_id uuid not null references messages(id) on delete cascade,
  deliverer_ip_hash text not null,
  delivered_at timestamptz not null default now(),
  unique (message_id, deliverer_ip_hash)
);

create index deliveries_deliverer_idx on deliveries (deliverer_ip_hash, delivered_at);
