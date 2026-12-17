-- Run only in a disposable, empty PostgreSQL cluster.
\set ON_ERROR_STOP on
create role anon;
create role authenticated;
create role service_role;
create table merchants(id uuid primary key,available_balance_usd numeric,updated_at timestamptz);
create table payments(id uuid primary key,merchant_id uuid,environment text,provider text,
  currency text,status text,stripe_locked boolean,stripe_intent_id text,stripe_destination text,
  amount_usd numeric,net_amount_usd numeric);
create table payment_balance_entries(payment_id uuid,merchant_id uuid,environment text,
  currency text,amount numeric,reversed_at timestamptz);
\ir ../supabase/migrations/20261217160000_stripe_events.sql
\ir ../supabase/migrations/20261217170000_stripe_adjustments.sql
do $$
declare
  m uuid:=gen_random_uuid();
  p uuid:=gen_random_uuid();
begin
  insert into merchants values(m,96,now());
  insert into payments(id,merchant_id,environment,provider,currency,status,stripe_locked,stripe_intent_id,amount_usd,net_amount_usd)
    values(p,m,'live','stripe','USD','succeeded',true,'intent',100,96);
  insert into payment_balance_entries values(p,m,'live','USD',96,null);
  insert into kobara_stripe_events(environment,event_id,event_type,object_id,intent_id,currency,occurred_at)
    select 'live',i::text,'charge.refunded','charge','intent','usd',now() from generate_series(1,6) i;
  perform reconcile_stripe_adjustment(p,0,'1',2500,0,0);
  perform reconcile_stripe_adjustment(p,0,'1',2500,0,0);
  assert (select available_balance_usd=72 from merchants where id=m);
  perform reconcile_stripe_adjustment(p,1,'2',2500,5000,0);
  assert (select available_balance_usd=24 from merchants where id=m);
  perform reconcile_stripe_adjustment(p,2,'3',2500,0,0);
  assert (select available_balance_usd=72 from merchants where id=m);
  perform reconcile_stripe_adjustment(p,3,'4',2500,0,5000);
  assert (select available_balance_usd=24 from merchants where id=m);
  perform reconcile_stripe_adjustment(p,4,'5',10000,0,0);
  assert (select available_balance_usd=0 from merchants where id=m);
  assert (select status='refunded' from payments where id=p);
  assert (select reversed_at is not null from payment_balance_entries where payment_id=p);
  update merchants set available_balance_usd=100;
  p:=gen_random_uuid();
  insert into payments(id,merchant_id,environment,provider,currency,status,stripe_locked,stripe_intent_id,amount_usd,net_amount_usd)
    values(p,m,'test','stripe','USD','succeeded',true,'sandbox',100,96);
  insert into kobara_stripe_events(environment,event_id,event_type,object_id,intent_id,currency,occurred_at)
    values('test','1','charge.refunded','charge','sandbox','usd',now());
  perform reconcile_stripe_adjustment(p,0,'1',10000,0,0);
  assert (select available_balance_usd=100 from merchants where id=m);
end $$;
