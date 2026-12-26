\set ON_ERROR_STOP on
create role anon;
create role authenticated;
create role service_role;
create table public.merchants (
  id uuid primary key, email text, business_name text, status text default 'active',
  account_access text default 'active', shopify_review_mode boolean default false,
  paypal_enabled boolean
);
create table public.settings (merchant_id uuid primary key, settings_json jsonb);
create table public.system_settings (key text primary key, value jsonb);
insert into public.system_settings values ('payment_provider_config','{"paypal_global_enabled":false}');
insert into public.merchants (id,email,business_name,paypal_enabled,shopify_review_mode) values
  ('00000000-0000-4000-8000-000000000001','a@example.invalid','A',false,false),
  ('00000000-0000-4000-8000-000000000002','b@example.invalid','B',false,false),
  ('00000000-0000-4000-8000-000000000003','c@example.invalid','C',false,true),
  ('00000000-0000-4000-8000-000000000004','A@example.invalid','Other business',false,false),
  ('00000000-0000-4000-8000-000000000005','d@example.invalid','D',true,false),
  ('00000000-0000-4000-8000-000000000006','e@example.invalid','E',false,false);
update public.merchants set status='suspended' where business_name='E';
\ir ../supabase/migrations/20261219120000_usd_activation_notices.sql
do $$ begin
  if (select count(*) from public.usd_activation_notices) <> 0 then raise exception 'migration must not notify retroactively'; end if;
end $$;
update public.merchants set paypal_enabled=true where business_name='A';
update public.merchants set paypal_enabled=true where business_name='A';
do $$ begin
  if (select count(*) from public.usd_activation_notices) <> 1 then raise exception 'individual activation duplicated'; end if;
end $$;
update public.system_settings set value='{"paypal_global_enabled":true}' where key='payment_provider_config';
do $$ begin
  if (select count(*) from public.usd_activation_notices) <> 2 then raise exception 'global eligibility or email deduplication failed'; end if;
end $$;
update public.system_settings set value='{"paypal_global_enabled":false}' where key='payment_provider_config';
do $$ begin
  if (select count(*) from public.claim_usd_activation_notice()) <> 1 then raise exception 'individual claim failed'; end if;
  if (select count(*) from public.claim_usd_activation_notice()) <> 0 then raise exception 'disabled or already claimed notice was delivered'; end if;
end $$;
update public.system_settings set value='{"paypal_global_enabled":true}' where key='payment_provider_config';
do $$ begin
  if (select count(*) from public.usd_activation_notices) <> 2 then raise exception 'reactivation duplicated'; end if;
  if (select count(*) from public.claim_usd_activation_notice()) <> 1 then raise exception 'remaining global claim failed'; end if;
  if (select count(*) from public.claim_usd_activation_notice()) <> 0 then raise exception 'duplicate claim'; end if;
  if has_table_privilege('authenticated','public.usd_activation_notices','SELECT') then raise exception 'private table exposed'; end if;
end $$;
select 'USD activation SQL regression passed' as result;
