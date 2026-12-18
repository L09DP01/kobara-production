begin;
create or replace function public.review_kobara_card_domains(
  p_merchant uuid,p_environment text,p_revision integer,p_profile jsonb,p_origins text[]
) returns void language plpgsql security definer set search_path=public as $$
begin
  if p_environment not in ('test','live') or jsonb_typeof(p_profile)<>'object'
    or p_profile->>'status' not in ('approved','suspended')
    or cardinality(p_origins)>10 then raise exception 'Invalid review'; end if;
  if exists(select 1 from unnest(p_origins) origin where origin !~ '^https://[a-zA-Z0-9.-]+(:[0-9]+)?$')
    or (p_profile->>'status'='approved' and cardinality(p_origins)=0) then raise exception 'Invalid domains'; end if;
  update public.kobara_card_accounts set profile=p_profile,revision=revision+1
    where merchant_id=p_merchant and environment=p_environment and revision=p_revision;
  if not found then raise exception 'Concurrent review'; end if;
  delete from public.kobara_checkout_origins where merchant_id=p_merchant and environment=p_environment;
  insert into public.kobara_checkout_origins(merchant_id,environment,origin)
    select p_merchant,p_environment,origin from unnest(p_origins) origin;
end $$;
revoke all on function public.review_kobara_card_domains(uuid,text,integer,jsonb,text[]) from public,anon,authenticated;
grant execute on function public.review_kobara_card_domains(uuid,text,integer,jsonb,text[]) to service_role;
commit;
