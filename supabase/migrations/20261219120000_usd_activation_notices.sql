begin;

create table public.usd_activation_notices (
  merchant_id uuid primary key references public.merchants(id) on delete cascade,
  email text not null unique,
  state text not null default 'pending' check (state in ('pending','sending','accepted','review')),
  created_at timestamptz not null default now(),
  claimed_at timestamptz,
  accepted_at timestamptz
);
alter table public.usd_activation_notices enable row level security;
revoke all on public.usd_activation_notices from public, anon, authenticated;
grant select, update on public.usd_activation_notices to service_role;
create index usd_activation_notices_pending on public.usd_activation_notices(created_at, merchant_id) where state = 'pending';

create function public.usd_notice_global_enabled()
returns boolean language sql stable set search_path = '' as $$
  select coalesce((select value->'paypal_global_enabled' = 'true'::jsonb
    from public.system_settings where key = 'payment_provider_config'), false);
$$;

create function public.enqueue_usd_activation_notices()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if TG_TABLE_NAME = 'system_settings' then
    if NEW.key <> 'payment_provider_config' or NEW.value->'paypal_global_enabled' is distinct from 'true'::jsonb then return NEW; end if;
    if TG_OP = 'UPDATE' then
      if OLD.value->'paypal_global_enabled' = 'true'::jsonb then return NEW; end if;
    end if;
    insert into public.usd_activation_notices(merchant_id,email)
      select m.id, lower(btrim(m.email)) from public.merchants m
      left join public.settings s on s.merchant_id = m.id
      where not coalesce(m.paypal_enabled, s.settings_json->'paypal_enabled' = 'true'::jsonb, false)
        and m.status = 'active' and coalesce(m.account_access,'active') in ('active','live','limited_live')
        and m.shopify_review_mode is not true and lower(btrim(m.email)) <> 'test@shopify.com'
        and btrim(m.email) ~ '^[^[:space:]@<>]+@[^[:space:]@<>]+\.[^[:space:]@<>]+$'
      order by m.id on conflict do nothing;
  else
    if NEW.paypal_enabled is not true or public.usd_notice_global_enabled() then return NEW; end if;
    if coalesce(OLD.paypal_enabled, (select settings_json->'paypal_enabled' = 'true'::jsonb
      from public.settings where merchant_id = NEW.id), false) then return NEW; end if;
    if NEW.status = 'active' and coalesce(NEW.account_access,'active') in ('active','live','limited_live')
      and NEW.shopify_review_mode is not true and lower(btrim(NEW.email)) <> 'test@shopify.com'
      and btrim(NEW.email) ~ '^[^[:space:]@<>]+@[^[:space:]@<>]+\.[^[:space:]@<>]+$' then
      insert into public.usd_activation_notices(merchant_id,email) values(NEW.id, lower(btrim(NEW.email)))
        on conflict do nothing;
    end if;
  end if;
  return NEW;
end;
$$;

create trigger usd_activation_global_notice after insert or update of value on public.system_settings
for each row execute function public.enqueue_usd_activation_notices();
create trigger usd_activation_individual_notice after update of paypal_enabled on public.merchants
for each row execute function public.enqueue_usd_activation_notices();

create function public.claim_usd_activation_notice()
returns table(merchant_id uuid, email text, business_name text) language sql set search_path = '' as $$
  with candidate as (
    select n.merchant_id from public.usd_activation_notices n
    join public.merchants m on m.id = n.merchant_id
    left join public.settings s on s.merchant_id = m.id
    where n.state = 'pending' and m.status = 'active'
      and coalesce(m.account_access,'active') in ('active','live','limited_live')
      and m.shopify_review_mode is not true and lower(btrim(m.email)) = n.email
      and (public.usd_notice_global_enabled() or coalesce(m.paypal_enabled,s.settings_json->'paypal_enabled' = 'true'::jsonb,false))
    order by n.created_at,n.merchant_id limit 1 for update of n skip locked
  ), claimed as (
    update public.usd_activation_notices n set state='sending',claimed_at=clock_timestamp()
    from candidate c where n.merchant_id=c.merchant_id returning n.merchant_id,n.email
  )
  select c.merchant_id,c.email,m.business_name::text from claimed c join public.merchants m on m.id=c.merchant_id;
$$;

revoke execute on function public.usd_notice_global_enabled(), public.enqueue_usd_activation_notices(), public.claim_usd_activation_notice() from public, anon, authenticated;
grant execute on function public.usd_notice_global_enabled(), public.claim_usd_activation_notice() to service_role;
commit;
