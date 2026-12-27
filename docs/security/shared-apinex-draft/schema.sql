-- Inactive test draft. Never applied to production by this script.
create table public.alo_apinex_shared_key (
  id integer primary key check (id=1),
  version smallint not null check (version=1),
  nonce text not null check (length(nonce)=16),
  ciphertext text not null check (length(ciphertext) between 24 and 400),
  revision integer not null check(revision>0)
);
alter table public.alo_apinex_shared_key enable row level security;
revoke all on public.alo_apinex_shared_key from public, anon, authenticated, service_role;
grant select,insert,update on public.alo_apinex_shared_key to service_role;
create table public.alo_apinex_shared_budget (
  id integer primary key check(id=1),
  day_utc date not null, day_count integer not null check(day_count>=0),
  minute_utc timestamptz not null, minute_count integer not null check(minute_count>=0)
);
alter table public.alo_apinex_shared_budget enable row level security;
revoke all on public.alo_apinex_shared_budget from public, anon, authenticated, service_role;
grant select,insert,update on public.alo_apinex_shared_budget to service_role;
create function public.reserve_alo_apinex_request(p_revision integer)
returns boolean language plpgsql security invoker set search_path='' as $$
declare
  now_utc timestamptz := clock_timestamp();
  d date := (now_utc at time zone 'UTC')::date;
  m timestamptz := date_trunc('minute',now_utc);
  current_revision integer;
  budget public.alo_apinex_shared_budget%rowtype;
begin
  select revision into current_revision from public.alo_apinex_shared_key where id=1 for update;
  if current_revision is null or current_revision<>p_revision then return false; end if;
  insert into public.alo_apinex_shared_budget values(1,d,0,m,0) on conflict(id) do nothing;
  select * into budget from public.alo_apinex_shared_budget where id=1 for update;
  if budget.day_utc<>d then budget.day_count:=0; end if;
  if budget.minute_utc<>m then budget.minute_count:=0; end if;
  if budget.day_count>=300 or budget.minute_count>=3 then return false; end if;
  update public.alo_apinex_shared_budget set day_utc=d,day_count=budget.day_count+1,minute_utc=m,minute_count=budget.minute_count+1 where id=1;
  return true;
end;
$$;
revoke all on function public.reserve_alo_apinex_request(integer) from public,anon,authenticated,service_role;
grant execute on function public.reserve_alo_apinex_request(integer) to service_role;
