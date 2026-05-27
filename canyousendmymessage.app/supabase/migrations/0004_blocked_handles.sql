-- supabase/migrations/0004_blocked_handles.sql

create type block_source as enum ('self_optout', 'admin');

create table blocked_handles (
  id uuid primary key default gen_random_uuid(),
  platform message_platform not null,
  handle text not null,
  source block_source not null,
  opt_out_token text,
  disputed boolean not null default false,
  created_at timestamptz not null default now(),
  unique (platform, handle)
);

create index blocked_handles_token_idx on blocked_handles (opt_out_token) where opt_out_token is not null;
