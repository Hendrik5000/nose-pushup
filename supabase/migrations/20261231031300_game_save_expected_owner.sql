-- Existing save format, table grants and rows stay unchanged. Elevated work is private;
-- updated clients pass the intended account for both reads and compare-and-swap writes.
-- The separately approved historical ALO-2027 schema must already be installed.
-- Do not create unusable RPCs against a missing save table on an uninitialized backend.
do $preflight$
begin
  if to_regclass('public.game_saves') is null or to_regprocedure('public.alo_member()') is null then
    raise exception 'ALO 2027 game save schema must be installed before the owner guard';
  end if;
end;
$preflight$;

create schema alo_game_save_private;
revoke all on schema alo_game_save_private from public, anon, authenticated, service_role;
grant usage on schema alo_game_save_private to authenticated, service_role;

create function alo_game_save_private.read_slot(p_expected_user uuid,p_game text,p_slot integer)
returns table(revision integer,data jsonb,updated_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := public.alo_member();
begin
  if p_expected_user is distinct from me then
    raise exception 'not_allowed' using errcode='42501';
  end if;
  if p_game is null or p_game !~ '^[a-z0-9-]{1,60}$' or p_slot is null or p_slot not between 0 and 2 then
    raise exception 'Invalid game slot' using errcode='22023';
  end if;
  return query select s.revision,s.data,s.updated_at from public.game_saves s
    where s.user_id=me and s.game=p_game and s.slot=p_slot;
end;
$$;
revoke all on function alo_game_save_private.read_slot(uuid,text,integer) from public,anon,authenticated,service_role;
grant execute on function alo_game_save_private.read_slot(uuid,text,integer) to authenticated,service_role;

create function alo_game_save_private.write_slot(p_expected_user uuid,p_game text,p_slot integer,p_data jsonb,p_revision integer)
returns integer language plpgsql security definer set search_path = '' as $$
declare me uuid := public.alo_member(); saved integer;
begin
  if p_expected_user is distinct from me then
    raise exception 'not_allowed' using errcode='42501';
  end if;
  if p_game is null or p_game !~ '^[a-z0-9-]{1,60}$' or p_slot is null or p_slot not between 0 and 2
    or p_data is null or p_revision is null or p_revision<0 or p_revision>=2147483647 then
    raise exception 'Invalid game slot or revision' using errcode='22023';
  end if;
  if p_revision=0 then
    insert into public.game_saves(user_id,game,slot,data) values(me,p_game,p_slot,p_data)
      on conflict do nothing returning revision into saved;
  else
    update public.game_saves set data=p_data,revision=revision+1,updated_at=now()
      where user_id=me and game=p_game and slot=p_slot and revision=p_revision returning revision into saved;
  end if;
  return saved;
end;
$$;
revoke all on function alo_game_save_private.write_slot(uuid,text,integer,jsonb,integer) from public,anon,authenticated,service_role;
grant execute on function alo_game_save_private.write_slot(uuid,text,integer,jsonb,integer) to authenticated,service_role;

create function public.game_save_read_for_owner(p_expected_user uuid,p_game text,p_slot integer)
returns table(revision integer,data jsonb,updated_at timestamptz)
language sql stable security invoker set search_path = '' as $$
  select * from alo_game_save_private.read_slot(p_expected_user,p_game,p_slot);
$$;
revoke all on function public.game_save_read_for_owner(uuid,text,integer) from public,anon,authenticated,service_role;
grant execute on function public.game_save_read_for_owner(uuid,text,integer) to authenticated;

create function public.game_save_write_for_owner(p_expected_user uuid,p_game text,p_slot integer,p_data jsonb,p_revision integer)
returns integer language sql security invoker set search_path = '' as $$
  select alo_game_save_private.write_slot(p_expected_user,p_game,p_slot,p_data,p_revision);
$$;
revoke all on function public.game_save_write_for_owner(uuid,text,integer,jsonb,integer) from public,anon,authenticated,service_role;
grant execute on function public.game_save_write_for_owner(uuid,text,integer,jsonb,integer) to authenticated;

-- Registered older clients continue to work during rollout, without public definer entry points.
create or replace function public.game_save_read(p_game text,p_slot integer)
returns table(revision integer,data jsonb,updated_at timestamptz)
language plpgsql stable security invoker set search_path = '' as $$
begin
  -- Historic unauthenticated service reads returned no rows; retain that behavior.
  if auth.uid() is null or auth.jwt()->>'is_anonymous' = 'true' then return; end if;
  return query select * from alo_game_save_private.read_slot(auth.uid(),p_game,p_slot);
end;
$$;
revoke all on function public.game_save_read(text,integer) from public,anon,authenticated,service_role;
grant execute on function public.game_save_read(text,integer) to authenticated,service_role;

create or replace function public.game_save_write(p_game text,p_slot integer,p_data jsonb,p_revision integer)
returns integer language sql security invoker set search_path = '' as $$
  select alo_game_save_private.write_slot(auth.uid(),p_game,p_slot,p_data,coalesce(p_revision,0));
$$;
revoke all on function public.game_save_write(text,integer,jsonb,integer) from public,anon,authenticated,service_role;
grant execute on function public.game_save_write(text,integer,jsonb,integer) to authenticated,service_role;
