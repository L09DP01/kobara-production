begin;
create table public.kobara_card_accounts (
 merchant_id uuid references public.merchants(id) on delete cascade,
 environment text check (environment in ('test','live')),
 revision integer not null default 0,
 profile jsonb not null,
 primary key(merchant_id, environment)
);
alter table public.kobara_card_accounts enable row level security;
revoke all on public.kobara_card_accounts from public, anon, authenticated;
grant select,insert,update on public.kobara_card_accounts to service_role;

alter table public.payments
 add column stripe_intent_id text unique,
 add column stripe_destination text,
 add column stripe_locked boolean not null default false,
 add constraint stripe_exclusive check (not stripe_locked or paypal_order_id is null),
 add constraint stripe_bound check (stripe_intent_id is null or stripe_locked);

-- Connect transfers already pay the merchant; sandbox charges never fund a wallet.
drop trigger on_payment_success on public.payments;
create trigger on_payment_success after update of status on public.payments
for each row when (old.status is distinct from new.status and not
 (new.stripe_locked and (new.environment = 'test' or new.stripe_destination is not null)))
execute function public.handle_payment_success();
commit;
