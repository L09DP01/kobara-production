begin;
alter table public.payments add column stripe_adjustment_version integer not null default 0;
create table public.stripe_adjustments (
  event_id text not null,
  environment text not null check(environment in ('live','test')),
  payment_id uuid references public.payments(id) not null,
  revision integer not null,
  refunded_minor bigint not null,
  disputed_minor bigint not null,
  lost_minor bigint not null,
  reserved_minor bigint not null,
  wallet_delta_minor bigint not null,
  connect_review boolean not null,
  created_at timestamptz not null default now(),
  primary key(environment,event_id),
  unique(payment_id,revision),
  foreign key(environment,event_id) references public.kobara_stripe_events(environment,event_id)
);
alter table public.stripe_adjustments enable row level security;
revoke all on public.stripe_adjustments from public,anon,authenticated;
grant select on public.stripe_adjustments to service_role;

-- Reconcile a fresh Stripe snapshot, never an incremental webhook amount.
create function public.reconcile_stripe_adjustment(
  p_payment uuid, p_revision integer, p_event text,
  p_refunded bigint, p_disputed bigint, p_lost bigint
) returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare
  p public.payments%rowtype;
  gross bigint;
  net bigint;
  previous bigint;
  target bigint;
  delta bigint := 0;
begin
  select * into strict p from public.payments where id=p_payment and stripe_locked
    and provider='stripe' and currency='USD' and status in ('succeeded','refunded') for update;
  if exists(select 1 from public.stripe_adjustments where environment=p.environment and event_id=p_event) then return; end if;
  if p.stripe_adjustment_version is distinct from p_revision or not exists(
    select 1 from public.kobara_stripe_events where event_id=p_event and environment=p.environment
      and intent_id=p.stripe_intent_id and currency='usd'
  ) then raise exception 'stale or unrelated Stripe snapshot'; end if;
  gross := round(p.amount_usd*100);
  net := round(p.net_amount_usd*100);
  if gross is null or net is null or net<=0 or net>gross or
     least(p_refunded,p_disputed,p_lost)<0 or greatest(p_refunded,p_disputed,p_lost)>gross
     or (p.status='refunded' and p_refunded<>gross) then raise exception 'invalid Stripe totals'; end if;
  select reserved_minor into previous from public.stripe_adjustments
    where payment_id=p.id and revision=p_revision;
  -- Reverse at most the net originally credited, proportional to gross exposure.
  target := round(net::numeric * least(gross,p_refunded+p_disputed+p_lost) / gross);
  if p.environment='live' and p.stripe_destination is null then
    perform 1 from public.payment_balance_entries where payment_id=p.id and merchant_id=p.merchant_id
      and environment='live' and currency='USD' and amount=net/100.0
      and (reversed_at is null or p.status='refunded') for update;
    if not found then raise exception 'missing original USD credit'; end if;
    delta := coalesce(previous,case when p.status='refunded' then net else 0 end)-target;
    if delta<>0 then
      update public.merchants set available_balance_usd=available_balance_usd+delta/100.0,
        updated_at=now() where id=p.merchant_id and available_balance_usd is not null;
      if not found then raise exception 'missing USD balance'; end if;
    end if;
    -- The existing full-refund trigger must not debit the same entry again.
    if p_refunded=gross then
      update public.payment_balance_entries set reversed_at=now() where payment_id=p.id and reversed_at is null;
    end if;
  end if;
  insert into public.stripe_adjustments(event_id,environment,payment_id,revision,refunded_minor,
    disputed_minor,lost_minor,reserved_minor,wallet_delta_minor,connect_review)
    values(p_event,p.environment,p.id,p_revision+1,p_refunded,p_disputed,p_lost,target,delta,p.stripe_destination is not null);
  update public.payments set stripe_adjustment_version=p_revision+1,
    status=case when p_refunded=gross then 'refunded' else status end where id=p.id;
end $$;
revoke all on function public.reconcile_stripe_adjustment(uuid,integer,text,bigint,bigint,bigint) from public,anon,authenticated;
grant execute on function public.reconcile_stripe_adjustment(uuid,integer,text,bigint,bigint,bigint) to service_role;
commit;
