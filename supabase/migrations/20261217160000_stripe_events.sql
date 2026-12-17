begin;
alter table public.payments add column checkout_methods text[];
create table public.kobara_checkout_origins (
  merchant_id uuid references public.merchants(id),
  environment text check(environment in ('live','test')),
  origin text not null,
  primary key(merchant_id,environment,origin)
);
alter table public.kobara_checkout_origins enable row level security;
revoke all on public.kobara_checkout_origins from public,anon,authenticated;
grant select,insert,delete on public.kobara_checkout_origins to service_role;
create table public.kobara_stripe_events (
  environment text not null check (environment in ('test','live')),
  event_id text not null,
  event_type text not null,
  object_id text not null,
  intent_id text not null,
  amount_minor bigint,
  currency text,
  occurred_at timestamptz not null,
  received_at timestamptz not null default now(),
  primary key(environment,event_id)
);
alter table public.kobara_stripe_events enable row level security;
revoke all on public.kobara_stripe_events from public,anon,authenticated;
grant select,insert on public.kobara_stripe_events to service_role;
create index kobara_stripe_events_intent on public.kobara_stripe_events(environment,intent_id,occurred_at);
commit;
