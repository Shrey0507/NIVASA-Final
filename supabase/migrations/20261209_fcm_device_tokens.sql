create table if not exists public.fcm_device_tokens (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  token text not null unique,
  platform text not null default 'web' check (platform in ('web')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists fcm_device_tokens_user_id_idx on public.fcm_device_tokens(user_id);
alter table public.fcm_device_tokens enable row level security;
-- No client-side policies: all token CRUD is performed by authenticated backend service-role code.
revoke all on public.fcm_device_tokens from anon, authenticated;
grant all on public.fcm_device_tokens to service_role;
