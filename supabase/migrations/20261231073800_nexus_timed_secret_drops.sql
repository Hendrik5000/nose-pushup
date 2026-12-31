-- Timed Secret Drops for existing direct Nexus conversations.
-- No message text is returned by the API before the database clock reaches opens_at.
do $preflight$
begin
  if to_regclass('public.conversations') is null or to_regclass('public.conversation_members') is null
    or to_regprocedure('public.is_registered_user()') is null
    or to_regprocedure('public.can_post_in_conversation(uuid)') is null
    or to_regprocedure('public.alo_blocked(uuid,uuid)') is null then
    raise exception 'Nexus conversation membership and block guards must exist';
  end if;
end;
$preflight$;

create schema alo_nexus_drop_private;
revoke all on schema alo_nexus_drop_private from public,anon,authenticated,service_role;
grant usage on schema alo_nexus_drop_private to authenticated;

create table alo_nexus_drop_private.drops (
  id uuid primary key,
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  sender_id uuid not null references auth.users(id) on delete cascade,
  recipient_id uuid not null references auth.users(id) on delete cascade,
  body text,
  withdrawn_at timestamptz,
  opens_at timestamptz not null,
  created_at timestamptz not null default now(),
  check (sender_id<>recipient_id and opens_at>created_at),
  check ((withdrawn_at is null and body is not null and char_length(btrim(body)) between 1 and 500 and char_length(body)<=500)
    or (withdrawn_at is not null and body is null))
);
alter table alo_nexus_drop_private.drops enable row level security;
revoke all on alo_nexus_drop_private.drops from public,anon,authenticated,service_role;
create index nexus_drop_conversation on alo_nexus_drop_private.drops(conversation_id,created_at desc);
create index nexus_drop_sender on alo_nexus_drop_private.drops(sender_id,created_at desc);

create function alo_nexus_drop_private.require_owner(p_expected_user uuid)
returns uuid language plpgsql stable security definer set search_path = '' as $$
declare me uuid := auth.uid();
begin
  if me is null or me is distinct from p_expected_user or not coalesce(public.is_registered_user(),false) then
    raise exception 'not_allowed' using errcode='42501';
  end if;
  return me;
end;
$$;
revoke all on function alo_nexus_drop_private.require_owner(uuid) from public,anon,authenticated,service_role;

create function alo_nexus_drop_private.peer_of(p_conversation uuid,p_owner uuid)
returns uuid language plpgsql stable security definer set search_path = '' as $$
declare peer uuid;
begin
  if not exists(select 1 from public.conversations c where c.id=p_conversation and c.kind='dm')
    or not exists(select 1 from public.conversation_members m where m.conversation_id=p_conversation and m.user_id=p_owner)
    or (select count(*) from public.conversation_members m where m.conversation_id=p_conversation)<>2
    or not coalesce(public.can_post_in_conversation(p_conversation),false) then
    return null;
  end if;
  select m.user_id into peer from public.conversation_members m
    where m.conversation_id=p_conversation and m.user_id<>p_owner;
  if peer is null or coalesce(public.alo_blocked(p_owner,peer),true) then return null; end if;
  return peer;
end;
$$;
revoke all on function alo_nexus_drop_private.peer_of(uuid,uuid) from public,anon,authenticated,service_role;

create function alo_nexus_drop_private.create_drop(p_expected_user uuid,p_conversation uuid,p_id uuid,p_opens_at timestamptz,p_body text)
returns boolean language plpgsql security definer set search_path = '' as $$
declare me uuid := alo_nexus_drop_private.require_owner(p_expected_user);
  peer uuid := alo_nexus_drop_private.peer_of(p_conversation,me);
  stamp timestamptz := now();
begin
  if peer is null then raise exception 'not_allowed' using errcode='42501'; end if;
  if p_id is null or p_opens_at is null or p_body is null or char_length(btrim(p_body)) not between 1 and 500
    or char_length(p_body)>500 then raise exception 'Invalid secret drop' using errcode='22023'; end if;
  -- Stable identity for retrying the same deliberately confirmed send.
  perform pg_advisory_xact_lock(hashtextextended(me::text,0));
  if exists(select 1 from alo_nexus_drop_private.drops d where d.id=p_id and d.sender_id=me) then
    return exists(select 1 from alo_nexus_drop_private.drops d where d.id=p_id and d.sender_id=me
      and d.conversation_id=p_conversation and d.recipient_id=peer and d.opens_at=p_opens_at and d.withdrawn_at is null and d.body=btrim(p_body));
  end if;
  if p_opens_at<stamp+interval '1 minute' or p_opens_at>stamp+interval '366 days' then
    raise exception 'Choose a future opening time' using errcode='22023';
  end if;
  if (select count(*) from alo_nexus_drop_private.drops d where d.sender_id=me and d.created_at>stamp-interval '1 day')>=20 then
    raise exception 'Daily secret drop limit' using errcode='22023';
  end if;
  insert into alo_nexus_drop_private.drops(id,conversation_id,sender_id,recipient_id,opens_at,body,created_at)
    values(p_id,p_conversation,me,peer,p_opens_at,btrim(p_body),stamp) on conflict(id) do nothing;
  return exists(select 1 from alo_nexus_drop_private.drops d where d.id=p_id and d.sender_id=me
    and d.conversation_id=p_conversation and d.recipient_id=peer and d.opens_at=p_opens_at and d.withdrawn_at is null and d.body=btrim(p_body));
end;
$$;
revoke all on function alo_nexus_drop_private.create_drop(uuid,uuid,uuid,timestamptz,text) from public,anon,authenticated,service_role;
grant execute on function alo_nexus_drop_private.create_drop(uuid,uuid,uuid,timestamptz,text) to authenticated;

create function alo_nexus_drop_private.list_drops(p_expected_user uuid,p_conversation uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare me uuid := alo_nexus_drop_private.require_owner(p_expected_user);
  peer uuid := alo_nexus_drop_private.peer_of(p_conversation,me);
begin
  if peer is null then raise exception 'not_allowed' using errcode='42501'; end if;
  -- Do not return old drops to a changed pair or a recipient who is no longer allowed in the DM.
  return coalesce((select jsonb_agg(d.item order by d.created_at desc,d.id) from (
    select x.id,x.created_at,jsonb_build_object('id',x.id,'senderId',x.sender_id,
      'opensAt',x.opens_at,'createdAt',x.created_at,'released',x.opens_at<=now(),
      'body',case when x.opens_at<=now() then x.body else null end) as item
    from alo_nexus_drop_private.drops x where x.conversation_id=p_conversation and x.withdrawn_at is null and
      ((x.sender_id=me and x.recipient_id=peer) or (x.recipient_id=me and x.sender_id=peer))
    order by x.created_at desc,x.id limit 100
  ) d), '[]'::jsonb);
end;
$$;
revoke all on function alo_nexus_drop_private.list_drops(uuid,uuid) from public,anon,authenticated,service_role;
grant execute on function alo_nexus_drop_private.list_drops(uuid,uuid) to authenticated;

create function alo_nexus_drop_private.remove_drop(p_expected_user uuid,p_conversation uuid,p_id uuid)
returns boolean language plpgsql security definer set search_path = '' as $$
declare me uuid := alo_nexus_drop_private.require_owner(p_expected_user); removed boolean;
begin
  -- A sender can remove their own stored copy even after a friendship ended.
  -- Remove the body, but keep the identifier so a delayed send cannot recreate it.
  update alo_nexus_drop_private.drops d set body=null,withdrawn_at=now()
    where d.id=p_id and d.conversation_id=p_conversation and d.sender_id=me and d.withdrawn_at is null
    returning true into removed;
  return coalesce(removed,false) or exists(select 1 from alo_nexus_drop_private.drops d
    where d.id=p_id and d.conversation_id=p_conversation and d.sender_id=me and d.withdrawn_at is not null);
end;
$$;
revoke all on function alo_nexus_drop_private.remove_drop(uuid,uuid,uuid) from public,anon,authenticated,service_role;
grant execute on function alo_nexus_drop_private.remove_drop(uuid,uuid,uuid) to authenticated;

create function public.alo_nexus_secret_drop_create(p_expected_user uuid,p_conversation uuid,p_id uuid,p_opens_at timestamptz,p_body text)
returns boolean language sql security invoker set search_path = '' as $$
  select alo_nexus_drop_private.create_drop(p_expected_user,p_conversation,p_id,p_opens_at,p_body);
$$;
revoke all on function public.alo_nexus_secret_drop_create(uuid,uuid,uuid,timestamptz,text) from public,anon,authenticated,service_role;
grant execute on function public.alo_nexus_secret_drop_create(uuid,uuid,uuid,timestamptz,text) to authenticated;

create function public.alo_nexus_secret_drop_list(p_expected_user uuid,p_conversation uuid)
returns jsonb language sql stable security invoker set search_path = '' as $$
  select alo_nexus_drop_private.list_drops(p_expected_user,p_conversation);
$$;
revoke all on function public.alo_nexus_secret_drop_list(uuid,uuid) from public,anon,authenticated,service_role;
grant execute on function public.alo_nexus_secret_drop_list(uuid,uuid) to authenticated;

create function public.alo_nexus_secret_drop_remove(p_expected_user uuid,p_conversation uuid,p_id uuid)
returns boolean language sql security invoker set search_path = '' as $$
  select alo_nexus_drop_private.remove_drop(p_expected_user,p_conversation,p_id);
$$;
revoke all on function public.alo_nexus_secret_drop_remove(uuid,uuid,uuid) from public,anon,authenticated,service_role;
grant execute on function public.alo_nexus_secret_drop_remove(uuid,uuid,uuid) to authenticated;
