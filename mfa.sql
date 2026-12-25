-- Run once in the Supabase SQL editor. Require a second factor only for enrolled accounts.
begin;
create schema if not exists cm_private;
create or replace function cm_private.factor_ok() returns boolean
language sql stable security definer set search_path = ''
as $$
  select coalesce(auth.jwt()->>'aal' = 'aal2', false)
    or not exists (
      select 1 from auth.mfa_factors
      where user_id = auth.uid() and status = 'verified' and factor_type = 'totp'
    )
$$;
revoke all on function cm_private.factor_ok() from public;
grant usage on schema cm_private to authenticated;
grant execute on function cm_private.factor_ok() to authenticated;
drop policy if exists portfolio_second_factor on public.portfolios;
create policy portfolio_second_factor on public.portfolios as restrictive
for all to authenticated using ((select cm_private.factor_ok()))
with check ((select cm_private.factor_ok()));
commit;
