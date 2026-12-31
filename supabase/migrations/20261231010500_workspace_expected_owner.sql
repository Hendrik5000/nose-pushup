-- Add guarded entry points without broadening direct table writes. Elevated code
-- lives in a dedicated non-public schema. Public and compatibility APIs are invokers.
-- The explicit expected owner protects requests whose browser session changed in flight.
create schema alo_workspace_private;
revoke all on schema alo_workspace_private from public, anon, authenticated;
grant usage on schema alo_workspace_private to authenticated;

create function alo_workspace_private.sync_record(
  p_expected_user uuid,p_id text,p_kind text,p_body jsonb,p_deleted boolean,p_revision bigint
) returns setof public.alo_records
language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid();
begin
  if me is null or p_expected_user is distinct from me
    or auth.jwt()->>'is_anonymous' = 'true' then
    raise exception 'Account changed or registered account required' using errcode='42501';
  end if;
  if p_revision is null or p_revision < 0 or p_revision >= 9007199254740991
    or p_deleted is null then
    raise exception 'Invalid workspace revision' using errcode='22023';
  end if;
  if p_revision = 0 then
    return query insert into public.alo_records(user_id,id,kind,body,deleted)
      values(me,p_id,p_kind,case when p_deleted then '{}'::jsonb else p_body end,p_deleted)
      on conflict do nothing returning *;
  else
    return query update public.alo_records
      set body=case when p_deleted then '{}'::jsonb else p_body end,
          deleted=p_deleted,revision=revision+1,updated_at=now()
      where user_id=me and id=p_id and kind=p_kind and revision=p_revision
      returning *;
  end if;
end;
$$;
revoke all on function alo_workspace_private.sync_record(uuid,text,text,jsonb,boolean,bigint) from public, anon, authenticated;
grant execute on function alo_workspace_private.sync_record(uuid,text,text,jsonb,boolean,bigint) to authenticated;

-- Destructive only on explicit confirmed user action; no row is modified during migration.
create function alo_workspace_private.erase_workspace(p_expected_user uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid();
begin
  if me is null or p_expected_user is distinct from me
    or auth.jwt()->>'is_anonymous' = 'true' then
    raise exception 'Account changed or registered account required' using errcode='42501';
  end if;
  if exists(select 1 from public.alo_records where user_id=me and revision>=9007199254740991) then
    raise exception 'Workspace revision limit' using errcode='22023';
  end if;
  update public.alo_records
    set body='{}'::jsonb,deleted=true,revision=revision+1,updated_at=now()
    where user_id=me;
end;
$$;
revoke all on function alo_workspace_private.erase_workspace(uuid) from public, anon, authenticated;
grant execute on function alo_workspace_private.erase_workspace(uuid) to authenticated;


create function public.alo_sync_record_for_owner(
  p_expected_user uuid,p_id text,p_kind text,p_body jsonb,p_deleted boolean,p_revision bigint
) returns setof public.alo_records
language sql security invoker set search_path = '' as $$
  select * from alo_workspace_private.sync_record(p_expected_user,p_id,p_kind,p_body,p_deleted,p_revision);
$$;
revoke all on function public.alo_sync_record_for_owner(uuid,text,text,jsonb,boolean,bigint) from public, anon, authenticated;
grant execute on function public.alo_sync_record_for_owner(uuid,text,text,jsonb,boolean,bigint) to authenticated;

create function public.alo_erase_workspace_for_owner(p_expected_user uuid)
returns void language sql security invoker set search_path = '' as $$
  select alo_workspace_private.erase_workspace(p_expected_user);
$$;
revoke all on function public.alo_erase_workspace_for_owner(uuid) from public, anon, authenticated;
grant execute on function public.alo_erase_workspace_for_owner(uuid) to authenticated;

-- Retain compatibility for existing registered clients, but remove their public
-- SECURITY DEFINER/search_path surface. Updated clients send the expected owner.
create or replace function public.alo_sync_record(
  p_id text,p_kind text,p_body jsonb,p_deleted boolean,p_revision bigint
) returns setof public.alo_records
language sql security invoker set search_path = '' as $$
  select * from alo_workspace_private.sync_record(auth.uid(),p_id,p_kind,p_body,p_deleted,p_revision);
$$;
revoke all on function public.alo_sync_record(text,text,jsonb,boolean,bigint) from public, anon, authenticated;
grant execute on function public.alo_sync_record(text,text,jsonb,boolean,bigint) to authenticated;

create or replace function public.alo_erase_workspace()
returns void language sql security invoker set search_path = '' as $$
  select alo_workspace_private.erase_workspace(auth.uid());
$$;
revoke all on function public.alo_erase_workspace() from public, anon, authenticated;
grant execute on function public.alo_erase_workspace() to authenticated;
