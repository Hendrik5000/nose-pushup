-- Preserve the existing device-list and sign-out APIs, but keep elevated access in a
-- non-exposed schema. The new API binds each operation to the intended current account.
do $preflight$
begin
  if to_regclass('auth.sessions') is null or to_regprocedure('public.alo_member()') is null
    or to_regprocedure('public.my_sessions()') is null
    or to_regprocedure('public.end_session(uuid)') is null then
    raise exception 'ALO 2027 device schema must be installed before the owner guard';
  end if;
end;
$preflight$;

create schema alo_account_devices_private;
revoke all on schema alo_account_devices_private from public, anon, authenticated, service_role;
grant usage on schema alo_account_devices_private to authenticated, service_role;

-- A valid JWT for the right account is not enough for this sensitive operation:
-- the caller's actual session must still be active and must belong to that account.
create function alo_account_devices_private.require_current(p_expected_user uuid)
returns uuid language plpgsql stable security definer set search_path = '' as $$
declare me uuid := public.alo_member();
begin
  if p_expected_user is distinct from me or not exists (
    select 1 from auth.sessions s where s.user_id=me
      and s.id::text = auth.jwt()->>'session_id'
      and (s.not_after is null or s.not_after > now())
  ) then
    raise exception 'not_allowed' using errcode='42501';
  end if;
  return me;
end;
$$;
revoke all on function alo_account_devices_private.require_current(uuid) from public,anon,authenticated,service_role;

create function alo_account_devices_private.read_sessions(p_expected_user uuid,p_strict boolean)
returns table(id uuid,device text,created_at timestamptz,last_used timestamptz,current boolean)
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := auth.uid();
begin
  if p_expected_user is distinct from me then
    raise exception 'not_allowed' using errcode='42501';
  end if;
  if p_strict then me := alo_account_devices_private.require_current(p_expected_user); end if;
  return query select s.id,left(s.user_agent,300),s.created_at,coalesce(s.updated_at,s.created_at),
    s.id::text = auth.jwt()->>'session_id'
  from auth.sessions s where s.user_id=me and (s.not_after is null or s.not_after > now())
  order by 5 desc,4 desc limit 50;
end;
$$;
revoke all on function alo_account_devices_private.read_sessions(uuid,boolean) from public,anon,authenticated,service_role;
grant execute on function alo_account_devices_private.read_sessions(uuid,boolean) to authenticated,service_role;

create function alo_account_devices_private.end_session(p_expected_user uuid,p_session uuid,p_strict boolean)
returns boolean language plpgsql security definer set search_path = '' as $$
declare me uuid := public.alo_member();
begin
  if p_expected_user is distinct from me then
    raise exception 'not_allowed' using errcode='42501';
  end if;
  if p_strict then me := alo_account_devices_private.require_current(p_expected_user); end if;
  delete from auth.sessions s where s.id=p_session and s.user_id=me
    and s.id::text is distinct from auth.jwt()->>'session_id';
  return found;
end;
$$;
revoke all on function alo_account_devices_private.end_session(uuid,uuid,boolean) from public,anon,authenticated,service_role;
grant execute on function alo_account_devices_private.end_session(uuid,uuid,boolean) to authenticated,service_role;

create function public.account_devices_read_for_owner(p_expected_user uuid)
returns table(id uuid,device text,created_at timestamptz,last_used timestamptz,current boolean)
language sql stable security invoker set search_path = '' as $$
  select * from alo_account_devices_private.read_sessions(p_expected_user,true);
$$;
revoke all on function public.account_devices_read_for_owner(uuid) from public,anon,authenticated,service_role;
grant execute on function public.account_devices_read_for_owner(uuid) to authenticated;

create function public.account_device_end_for_owner(p_expected_user uuid,p_session uuid)
returns boolean language sql security invoker set search_path = '' as $$
  select alo_account_devices_private.end_session(p_expected_user,p_session,true);
$$;
revoke all on function public.account_device_end_for_owner(uuid,uuid) from public,anon,authenticated,service_role;
grant execute on function public.account_device_end_for_owner(uuid,uuid) to authenticated;

-- Keep the behavior and roles of existing clients during rollout.
create or replace function public.my_sessions()
returns table(id uuid,device text,created_at timestamptz,last_used timestamptz,current boolean)
language sql stable security invoker set search_path = '' as $$
  select * from alo_account_devices_private.read_sessions(auth.uid(),false);
$$;
revoke all on function public.my_sessions() from public,anon,authenticated,service_role;
grant execute on function public.my_sessions() to authenticated,service_role;

create or replace function public.end_session(p_session uuid)
returns boolean language sql security invoker set search_path = '' as $$
  select alo_account_devices_private.end_session(auth.uid(),p_session,false);
$$;
revoke all on function public.end_session(uuid) from public,anon,authenticated,service_role;
grant execute on function public.end_session(uuid) to authenticated,service_role;
