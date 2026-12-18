begin;
create table public.kobara_payment_widgets (
  id uuid primary key default gen_random_uuid(),
  merchant_id uuid not null references public.merchants(id),
  environment text not null check(environment in ('test','live')),
  name text not null check(length(name) between 1 and 100),
  methods text[] not null,
  appearance jsonb not null default '{}',
  active boolean not null default true,
  created_at timestamptz not null default now()
);
alter table public.kobara_payment_widgets enable row level security;
revoke all on public.kobara_payment_widgets from public,anon,authenticated;
grant select,insert,update on public.kobara_payment_widgets to service_role;
alter table public.kobara_checkout_sessions add column widget_id uuid references public.kobara_payment_widgets(id);
commit;
