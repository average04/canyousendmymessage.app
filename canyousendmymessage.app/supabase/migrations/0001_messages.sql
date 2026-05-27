-- supabase/migrations/0001_messages.sql

create type message_status as enum ('pending_review', 'approved', 'rejected');
create type message_platform as enum ('instagram', 'tiktok', 'twitter', 'facebook');

create table messages (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  body text not null check (char_length(body) > 0 and char_length(body) <= 280),
  target_platform message_platform not null,
  target_handle text not null,
  status message_status not null default 'pending_review',
  ai_scores jsonb,
  rejection_reason text,
  sender_token text not null,
  relay_click_count int not null default 0,
  permalink_view_count int not null default 0,
  submitter_ip_hash text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  published_at timestamptz
);

create index messages_status_created_idx on messages (status, created_at desc);
create index messages_target_idx on messages (target_platform, target_handle);
create index messages_submitter_idx on messages (submitter_ip_hash, created_at);
create index messages_sender_token_idx on messages (sender_token);

-- Auto-update updated_at on any row change.
create or replace function touch_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger messages_touch_updated_at
  before update on messages
  for each row
  execute function touch_updated_at();
