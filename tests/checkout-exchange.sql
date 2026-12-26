\set ON_ERROR_STOP on
create role anon;
create role authenticated;
create role service_role;
create table public.merchants(id uuid primary key);
create table public.system_settings(key text primary key,value jsonb);
create table public.payments(id uuid primary key,merchant_id uuid,currency text,provider text,amount numeric,fee_amount numeric,net_amount numeric,metadata jsonb);
insert into public.merchants values ('00000000-0000-4000-8000-000000000001');
insert into public.system_settings values ('payment_provider_config','{"paypal_htg_per_usd":130}');
insert into public.payments values ('00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000001','HTG','carte',1300,50,1250,'{}');
\ir ../supabase/migrations/20261219130000_merchant_checkout_exchange_rates.sql
insert into public.merchant_checkout_exchange_rates(merchant_id,htg_per_usd) values ('00000000-0000-4000-8000-000000000001',150);
insert into public.payments(id,merchant_id,currency,provider,amount,fee_amount,net_amount,metadata,checkout_fx) values
('00000000-0000-4000-8000-000000000002','00000000-0000-4000-8000-000000000001','HTG','carte',1500,58.5,1441.5,'{"original_quote":{"amount":1},"exchange_rate":1}','{"amount_usd":1}'),
('00000000-0000-4000-8000-000000000003','00000000-0000-4000-8000-000000000001','HTG','moncash',1500,58.5,1441.5,'{}',null),
('00000000-0000-4000-8000-000000000004','00000000-0000-4000-8000-000000000001','USD','carte',10,1,9,'{}',null);
update public.merchant_checkout_exchange_rates set htg_per_usd=175;
do $$ begin
  if (select checkout_fx->>'amount_usd' from public.payments where id='00000000-0000-4000-8000-000000000002')::numeric <> 10 then raise exception 'wrong locked amount'; end if;
  if (select metadata->'original_quote'->>'amount' from public.payments where id='00000000-0000-4000-8000-000000000002')::numeric <> 1500 then raise exception 'spoofed quote'; end if;
  if (select count(*) from public.payments where checkout_fx is not null) <> 1 then raise exception 'legacy or local payment modified'; end if;
  begin
    update public.payments set checkout_fx='{}' where id='00000000-0000-4000-8000-000000000002';
    raise exception 'snapshot unexpectedly mutable';
  exception when others then
    if sqlerrm <> 'checkout_fx_immutable' then raise; end if;
  end;
end $$;
delete from public.merchant_checkout_exchange_rates;
insert into public.payments(id,merchant_id,currency,provider,amount,fee_amount,net_amount,metadata) values
('00000000-0000-4000-8000-000000000005','00000000-0000-4000-8000-000000000001','HTG','kobara',1300,50,1250,'{}');
do $$ begin
  if (select checkout_fx->>'amount_usd' from public.payments where id='00000000-0000-4000-8000-000000000005')::numeric <> 10 then raise exception 'default incorrect'; end if;
  if has_table_privilege('authenticated','public.merchant_checkout_exchange_rates','UPDATE') then raise exception 'rate table exposed'; end if;
end $$;
select 'checkout exchange regression passed' as result;
