begin;
-- Session credentials never grant write access to financial records.
create table public.kobara_checkout_sessions (
  id uuid primary key default gen_random_uuid(),
  merchant_id uuid not null references public.merchants(id),
  payment_id uuid not null references public.payments(id),
  environment text not null check (environment in ('test','live')),
  token_hash text not null check (token_hash ~ '^[a-f0-9]{64}$'),
  origin text not null,
  order_reference text not null check (length(order_reference) between 1 and 200),
  payment_methods text[] not null,
  expires_at timestamptz not null,
  created_at timestamptz not null default now(),
  unique (merchant_id, environment, payment_id, origin)
);
create index kobara_checkout_sessions_expiry on public.kobara_checkout_sessions(expires_at);
alter table public.kobara_checkout_sessions enable row level security;
revoke all on public.kobara_checkout_sessions from public, anon, authenticated;
grant select, insert on public.kobara_checkout_sessions to service_role;
commit;
