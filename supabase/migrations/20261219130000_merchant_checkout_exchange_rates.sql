begin;
create table public.merchant_checkout_exchange_rates (
  merchant_id uuid primary key references public.merchants(id) on delete cascade,
  htg_per_usd numeric not null check (htg_per_usd between 1 and 1000 and htg_per_usd = round(htg_per_usd,4)),
  updated_at timestamptz not null default now()
);
alter table public.merchant_checkout_exchange_rates enable row level security;
revoke all on public.merchant_checkout_exchange_rates from public, anon, authenticated;
grant select, insert, update, delete on public.merchant_checkout_exchange_rates to service_role;

alter table public.payments add column checkout_fx jsonb;

create function public.lock_checkout_fx()
returns trigger language plpgsql security definer set search_path='' as $$
declare
  rate numeric;
  origin text := 'merchant';
begin
  if TG_OP = 'UPDATE' then
    if NEW.checkout_fx is distinct from OLD.checkout_fx then raise exception 'checkout_fx_immutable'; end if;
    return NEW;
  end if;
  NEW.checkout_fx := null;
  if NEW.currency = 'HTG' and NEW.provider in ('kobara','carte','card','paypal','stripe','apple_pay','google_pay') then
    select htg_per_usd into rate from public.merchant_checkout_exchange_rates where merchant_id=NEW.merchant_id;
    if rate is null then
      origin := 'kobara';
      select (value->>'paypal_htg_per_usd')::numeric into rate from public.system_settings where key='payment_provider_config';
      rate := coalesce(rate,130);
    end if;
    if rate < 1 or rate > 1000 then raise exception 'checkout_fx_rate_invalid'; end if;
    NEW.checkout_fx := jsonb_build_object(
      'htg_per_usd',rate,'source',origin,'locked_at',clock_timestamp(),
      'amount_usd',round(NEW.amount / rate,2),
      'original_quote',jsonb_build_object('amount',NEW.amount,'fee_amount',NEW.fee_amount,'net_amount',NEW.net_amount,'currency','HTG')
    );
    NEW.metadata := coalesce(NEW.metadata,'{}'::jsonb) - 'exchange_rate' - 'stripe_conversion' - 'htg_per_usd' - 'settlement_currency';
    NEW.metadata := NEW.metadata || jsonb_build_object('original_quote',NEW.checkout_fx->'original_quote');
  end if;
  return NEW;
end;
$$;

create trigger payment_checkout_fx_insert before insert on public.payments
for each row execute function public.lock_checkout_fx();
create trigger payment_checkout_fx_immutable before update of checkout_fx on public.payments
for each row execute function public.lock_checkout_fx();
revoke execute on function public.lock_checkout_fx() from public, anon, authenticated;
commit;
