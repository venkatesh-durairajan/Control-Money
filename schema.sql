create table public.portfolios (
 owner uuid primary key references auth.users(id) on delete cascade,
 payload jsonb not null
);
alter table public.portfolios enable row level security;
grant select,insert,update,delete on public.portfolios to authenticated;
create policy own_portfolio on public.portfolios for all to authenticated
using ((select auth.uid()) = owner) with check ((select auth.uid()) = owner);
