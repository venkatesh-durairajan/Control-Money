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

-- Only report whether this migration's restrictive policy is installed.
create or replace function public.cm_mfa_ready() returns boolean
language sql stable security invoker set search_path = ''
as $$
  select exists (
    select 1 from pg_catalog.pg_policies p
    join pg_catalog.pg_tables t using (schemaname, tablename)
    where p.schemaname = 'public' and p.tablename = 'portfolios'
      and t.rowsecurity and p.policyname = 'portfolio_second_factor'
      and p.permissive = 'RESTRICTIVE' and p.cmd = 'ALL'
      and 'authenticated' = any(p.roles)
  )
$$;
revoke all on function public.cm_mfa_ready() from public, anon;
grant execute on function public.cm_mfa_ready() to authenticated;
notify pgrst, 'reload schema';
commit;
