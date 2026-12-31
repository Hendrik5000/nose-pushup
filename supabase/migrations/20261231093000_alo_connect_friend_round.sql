-- A shared chess appointment/round, not a network chess engine or rewards ledger.
create schema alo_connect_round_private;
revoke all on schema alo_connect_round_private from public,anon,authenticated,service_role;
grant usage on schema alo_connect_round_private to authenticated;

create table alo_connect_round_private.rounds (
  id uuid primary key,
  host_id uuid not null references auth.users(id) on delete cascade,
  guest_id uuid not null references auth.users(id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 1 and 60 and char_length(title)<=60),
  challenge text not null default '' check (char_length(challenge)<=120),
  loser_only boolean not null default false,
  state text not null default 'pending' check(state in ('pending','accepted','declined','cancelled','completed')),
  host_result text check(host_result in ('host','guest','draw')),
  guest_result text check(guest_result in ('host','guest','draw')),
  host_done boolean not null default false,
  guest_done boolean not null default false,
  created_at timestamptz not null default now(),
  check(host_id<>guest_id),
  check(state<>'completed' or (host_result is not null and host_result=guest_result))
);
alter table alo_connect_round_private.rounds enable row level security;
revoke all on alo_connect_round_private.rounds from public,anon,authenticated,service_role;
create index alo_connect_round_host on alo_connect_round_private.rounds(host_id,created_at desc);
create index alo_connect_round_guest on alo_connect_round_private.rounds(guest_id,created_at desc);

create function alo_connect_round_private.owner(p_expected_user uuid)
returns uuid language plpgsql stable security definer set search_path='' as $$
declare me uuid := auth.uid();
begin
  if me is null or me is distinct from p_expected_user or not coalesce(public.is_registered_user(),false) then
    raise exception 'not_allowed' using errcode='42501';
  end if;
  return me;
end;
$$;
revoke all on function alo_connect_round_private.owner(uuid) from public,anon,authenticated,service_role;

create function alo_connect_round_private.pair_allowed(p_me uuid,p_peer uuid)
returns boolean language sql stable security definer set search_path='' as $$
  select p_me<>p_peer and coalesce(public.are_friends(p_me,p_peer),false)
    and not coalesce(public.alo_blocked(p_me,p_peer),true);
$$;
revoke all on function alo_connect_round_private.pair_allowed(uuid,uuid) from public,anon,authenticated,service_role;

create function alo_connect_round_private.create_round(p_expected_user uuid,p_id uuid,p_guest uuid,p_title text,p_challenge text,p_loser_only boolean)
returns boolean language plpgsql security definer set search_path='' as $$
declare me uuid := alo_connect_round_private.owner(p_expected_user);
begin
  if p_id is null or p_guest is null or not alo_connect_round_private.pair_allowed(me,p_guest)
    or p_title is null or char_length(btrim(p_title)) not between 1 and 60 or char_length(p_title)>60
    or p_challenge is null or char_length(p_challenge)>120 or p_loser_only is null then
    raise exception 'invalid_round' using errcode='22023';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(me::text,0));
  if exists(select 1 from alo_connect_round_private.rounds r where r.id=p_id and r.host_id=me) then
    return exists(select 1 from alo_connect_round_private.rounds r where r.id=p_id and r.host_id=me
      and r.guest_id=p_guest and r.title=btrim(p_title) and r.challenge=btrim(p_challenge) and r.loser_only=p_loser_only);
  end if;
  if (select count(*) from alo_connect_round_private.rounds r where r.host_id=me and r.created_at>now()-interval '1 day')>=10 then
    raise exception 'daily_round_limit' using errcode='22023';
  end if;
  insert into alo_connect_round_private.rounds(id,host_id,guest_id,title,challenge,loser_only)
    values(p_id,me,p_guest,btrim(p_title),btrim(p_challenge),p_loser_only) on conflict(id) do nothing;
  return exists(select 1 from alo_connect_round_private.rounds r where r.id=p_id and r.host_id=me
    and r.guest_id=p_guest and r.title=btrim(p_title) and r.challenge=btrim(p_challenge) and r.loser_only=p_loser_only);
end;
$$;
revoke all on function alo_connect_round_private.create_round(uuid,uuid,uuid,text,text,boolean) from public,anon,authenticated,service_role;
grant execute on function alo_connect_round_private.create_round(uuid,uuid,uuid,text,text,boolean) to authenticated;

create function alo_connect_round_private.act_round(p_expected_user uuid,p_id uuid,p_action text,p_result text)
returns boolean language plpgsql security definer set search_path='' as $$
declare me uuid := alo_connect_round_private.owner(p_expected_user);
  row alo_connect_round_private.rounds%rowtype; peer uuid; host boolean; own_result text; other_result text;
begin
  select * into row from alo_connect_round_private.rounds r where r.id=p_id and me in(r.host_id,r.guest_id) for update;
  if not found then return false; end if;
  host := row.host_id=me;
  peer := case when host then row.guest_id else row.host_id end;
  if not alo_connect_round_private.pair_allowed(me,peer) then return false; end if;
  if p_action='accept' and not host then
    if row.state='accepted' then return true; end if;
    if row.state<>'pending' or row.created_at<now()-interval '7 days' then return false; end if;
    update alo_connect_round_private.rounds set state='accepted' where id=p_id;
  elsif p_action='decline' and not host then
    if row.state='declined' then return true; end if;
    if row.state<>'pending' then return false; end if;
    update alo_connect_round_private.rounds set state='declined' where id=p_id;
  elsif p_action='cancel' then
    if row.state='cancelled' then return true; end if;
    if row.state not in ('pending','accepted') then return false; end if;
    update alo_connect_round_private.rounds set state='cancelled',host_result=null,guest_result=null where id=p_id;
  elsif p_action='report' and p_result in ('host','guest','draw') then
    own_result:=case when host then row.host_result else row.guest_result end;
    other_result:=case when host then row.guest_result else row.host_result end;
    if row.state='completed' then return own_result=p_result; end if;
    if row.state<>'accepted' then return false; end if;
    update alo_connect_round_private.rounds set
      host_result=case when host then p_result else host_result end,
      guest_result=case when not host then p_result else guest_result end,
      state=case when other_result=p_result then 'completed' else 'accepted' end where id=p_id;
  elsif p_action='challenge_done' then
    -- The person may privately mark only their own voluntary participation; this never writes a workout or XP.
    if row.state<>'completed' or not length(btrim(row.challenge))>0
      or (row.loser_only and (row.host_result='draw' or row.host_result=case when host then 'host' else 'guest' end))
      then return false; end if;
    update alo_connect_round_private.rounds set host_done=case when host then true else host_done end,
      guest_done=case when not host then true else guest_done end where id=p_id;
  else return false;
  end if;
  return true;
end;
$$;
revoke all on function alo_connect_round_private.act_round(uuid,uuid,text,text) from public,anon,authenticated,service_role;
grant execute on function alo_connect_round_private.act_round(uuid,uuid,text,text) to authenticated;

create function alo_connect_round_private.list_rounds(p_expected_user uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare me uuid := alo_connect_round_private.owner(p_expected_user);
begin
  return coalesce((select jsonb_agg(q.item order by q.created_at desc,q.id) from (
    select r.id,r.created_at,jsonb_build_object('id',r.id,'host',r.host_id=me,'peer',case when r.host_id=me then r.guest_id else r.host_id end,
      'title',r.title,'challenge',r.challenge,'loserOnly',r.loser_only,'state',r.state,
      'expired',r.state='pending' and r.created_at<now()-interval '7 days',
      'ownResult',case when r.host_id=me then r.host_result else r.guest_result end,
      'otherReported',case when r.host_id=me then r.guest_result is not null else r.host_result is not null end,
      'ownDone',case when r.host_id=me then r.host_done else r.guest_done end) as item
    from alo_connect_round_private.rounds r where me in(r.host_id,r.guest_id)
      and alo_connect_round_private.pair_allowed(me,case when r.host_id=me then r.guest_id else r.host_id end)
    order by r.created_at desc,r.id limit 100
  ) q),'[]'::jsonb);
end;
$$;
revoke all on function alo_connect_round_private.list_rounds(uuid) from public,anon,authenticated,service_role;
grant execute on function alo_connect_round_private.list_rounds(uuid) to authenticated;

create function public.alo_connect_round_create(p_expected_user uuid,p_id uuid,p_guest uuid,p_title text,p_challenge text,p_loser_only boolean)
returns boolean language sql security invoker set search_path='' as $$
  select alo_connect_round_private.create_round(p_expected_user,p_id,p_guest,p_title,p_challenge,p_loser_only);
$$;
create function public.alo_connect_round_act(p_expected_user uuid,p_id uuid,p_action text,p_result text)
returns boolean language sql security invoker set search_path='' as $$
  select alo_connect_round_private.act_round(p_expected_user,p_id,p_action,p_result);
$$;
create function public.alo_connect_round_list(p_expected_user uuid)
returns jsonb language sql stable security invoker set search_path='' as $$
  select alo_connect_round_private.list_rounds(p_expected_user);
$$;
revoke all on function public.alo_connect_round_create(uuid,uuid,uuid,text,text,boolean),public.alo_connect_round_act(uuid,uuid,text,text),public.alo_connect_round_list(uuid) from public,anon,authenticated,service_role;
grant execute on function public.alo_connect_round_create(uuid,uuid,uuid,text,text,boolean),public.alo_connect_round_act(uuid,uuid,text,text),public.alo_connect_round_list(uuid) to authenticated;
