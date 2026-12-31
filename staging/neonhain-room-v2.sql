-- Review/test only: do not run on a production database or place in automatic migrations.
begin;
create schema neonhain_room_private_v2;
revoke all on schema neonhain_room_private_v2 from public, anon, authenticated;
grant usage on schema neonhain_room_private_v2 to authenticated;

create table neonhain_room_private_v2.rooms (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (code ~ '^[A-HJ-NP-Z2-9]{8}$'),
  owner_id uuid not null unique references auth.users(id) on delete cascade,
  expires_at timestamptz not null,
  version bigint not null default 0
);
create index on neonhain_room_private_v2.rooms(expires_at);
create table neonhain_room_private_v2.members (
  room_id uuid not null references neonhain_room_private_v2.rooms(id) on delete cascade,
  user_id uuid not null unique references auth.users(id) on delete cascade,
  lease uuid not null default gen_random_uuid(),
  slot smallint not null check (slot between 1 and 4),
  heartbeat timestamptz not null,
  last_pose_at timestamptz,
  pose jsonb,
  primary key(room_id,user_id),
  unique(room_id,slot)
);
create table neonhain_room_private_v2.join_limit (
  user_id uuid primary key references auth.users(id) on delete cascade,
  started_at timestamptz not null,
  attempts integer not null
);
alter table neonhain_room_private_v2.rooms enable row level security;
alter table neonhain_room_private_v2.members enable row level security;
alter table neonhain_room_private_v2.join_limit enable row level security;
revoke all on all tables in schema neonhain_room_private_v2 from public, anon, authenticated;

create function neonhain_room_private_v2.run(op jsonb) returns jsonb
language plpgsql security definer set search_path = pg_catalog
as $$
declare
  actor uuid := auth.uid();
  verb text := op->>'action';
  at_time timestamptz := clock_timestamp();
  room neonhain_room_private_v2.rooms%rowtype;
  member neonhain_room_private_v2.members%rowtype;
  invite text;
  free_slot smallint;
  attempt_count integer;
  incoming_pose jsonb := op->'pose';
  requested_room uuid;
  requested_lease uuid;
  symbols constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  entropy bigint;
begin
  if actor is null or (auth.jwt()->>'is_anonymous') is distinct from 'false' then
    raise exception 'Sign-in required' using errcode = '42501';
  end if;
  if op is null or jsonb_typeof(op) <> 'object' or octet_length(op::text) > 1024
    or op->>'expected_owner' is distinct from actor::text then return null; end if;
  if verb is null or verb not in ('create','join','sync','leave') then return null; end if;
  if (op - case verb
      when 'create' then array['action','expected_owner']::text[]
      when 'join' then array['action','expected_owner','code']::text[]
      when 'sync' then array['action','expected_owner','room','lease','pose']::text[]
      else array['action','expected_owner','room','lease']::text[]
      end) <> '{}'::jsonb then return null; end if;

  if verb in ('create','join') then
    -- Serialise room membership changes by account: one active membership per account.
    perform pg_advisory_xact_lock(hashtextextended(actor::text, 701));
    delete from neonhain_room_private_v2.rooms
    where id in (select r.id from neonhain_room_private_v2.rooms r
      where r.expires_at <= at_time order by r.expires_at for update skip locked limit 20);
    delete from neonhain_room_private_v2.join_limit
    where user_id in (select j.user_id from neonhain_room_private_v2.join_limit j
      where j.started_at < at_time - interval '1 day' for update skip locked limit 20);
    -- A disconnected guest may restart after 45 seconds without revoking a host's room.
    delete from neonhain_room_private_v2.members m
      using neonhain_room_private_v2.rooms r
      where m.user_id=actor and m.room_id=r.id and r.owner_id<>actor
        and m.heartbeat <= at_time - interval '45 seconds';
    delete from neonhain_room_private_v2.rooms r
      where r.expires_at <= at_time and exists
        (select 1 from neonhain_room_private_v2.members m where m.room_id=r.id and m.user_id=actor);
  end if;

  if verb = 'create' then
    select r.* into room from neonhain_room_private_v2.rooms r where r.owner_id=actor for update;
    if found then
      -- Explicit reconnect obtains a new lease; a stale tab can no longer sync or close.
      update neonhain_room_private_v2.members set lease=gen_random_uuid(),
        heartbeat=at_time, pose=null, last_pose_at=null
        where room_id=room.id and user_id=actor returning * into member;
      if not found then return null; end if;
      update neonhain_room_private_v2.rooms set expires_at=at_time+interval '15 minutes',
        version=version+1 where id=room.id;
      return jsonb_build_object('id',room.id,'code',room.code,'slot',1,'lease',member.lease);
    end if;
    if exists (select 1 from neonhain_room_private_v2.members where user_id=actor) then return null; end if;
    for retry in 1..5 loop
      -- 40 random bits from the first ten UUID hex digits (before version/variant bits).
      entropy := ('x' || left(replace(gen_random_uuid()::text, '-', ''),10))::bit(40)::bigint;
      invite := '';
      for i in 1..8 loop
        invite := invite || substr(symbols, ((entropy & 31)::integer)+1, 1);
        entropy := entropy >> 5;
      end loop;
      insert into neonhain_room_private_v2.rooms(code,owner_id,expires_at)
        values(invite,actor,at_time+interval '15 minutes')
        on conflict(code) do nothing returning * into room;
      if found then exit; end if;
    end loop;
    if room.id is null then return null; end if;
    insert into neonhain_room_private_v2.members(room_id,user_id,slot,heartbeat)
      values(room.id,actor,1,at_time) returning * into member;
    return jsonb_build_object('id',room.id,'code',room.code,'slot',1,'lease',member.lease);
  end if;

  if verb = 'join' then
    insert into neonhain_room_private_v2.join_limit as l(user_id,started_at,attempts)
      values(actor,at_time,1)
      on conflict (user_id) do update set
        attempts=case when l.started_at<=at_time-interval '1 minute' then 1
                      else least(l.attempts+1,9) end,
        started_at=case when l.started_at<=at_time-interval '1 minute' then at_time
                        else l.started_at end
      returning attempts into attempt_count;
    if attempt_count>8 then return null; end if;
    invite := op->>'code';
    if invite is null or invite !~ '^[A-HJ-NP-Z2-9]{8}$' then return null; end if;
    select * into room from neonhain_room_private_v2.rooms r
      where r.code=invite and r.expires_at>at_time for update;
    if not found or room.owner_id=actor then return null; end if;
    select * into member from neonhain_room_private_v2.members m where m.user_id=actor;
    if found then
      if member.room_id<>room.id then return null; end if;
      update neonhain_room_private_v2.members set lease=gen_random_uuid(),heartbeat=at_time,
        pose=null,last_pose_at=null where room_id=room.id and user_id=actor returning * into member;
      update neonhain_room_private_v2.rooms set version=version+1,
        expires_at=at_time+interval '15 minutes' where id=room.id;
      return jsonb_build_object('id',room.id,'slot',member.slot,'lease',member.lease);
    end if;
    delete from neonhain_room_private_v2.members
      where room_id=room.id and user_id<>room.owner_id and heartbeat<=at_time-interval '45 seconds';
    select n::smallint into free_slot from generate_series(2,4) n
      where not exists (select 1 from neonhain_room_private_v2.members m
        where m.room_id=room.id and m.slot=n) order by n limit 1;
    if free_slot is null then return null; end if;
    insert into neonhain_room_private_v2.members(room_id,user_id,slot,heartbeat)
      values(room.id,actor,free_slot,at_time) returning * into member;
    update neonhain_room_private_v2.rooms set version=version+1,
      expires_at=at_time+interval '15 minutes' where id=room.id;
    return jsonb_build_object('id',room.id,'slot',free_slot,'lease',member.lease);
  end if;

  if coalesce(op->>'room','') !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    or coalesce(op->>'lease','') !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    then return null; end if;
  requested_room := (op->>'room')::uuid;
  requested_lease := (op->>'lease')::uuid;
  select r.* into room from neonhain_room_private_v2.rooms r
    join neonhain_room_private_v2.members m on r.id=m.room_id
      and m.user_id=actor and m.lease=requested_lease
    where r.id=requested_room and r.expires_at>at_time for update of r;
  if not found then return null; end if;
  at_time := clock_timestamp();
  select * into member from neonhain_room_private_v2.members
    where room_id=room.id and user_id=actor and lease=requested_lease for update;
  if not found or room.expires_at<=at_time then return null; end if;
  if actor<>room.owner_id and member.heartbeat<=at_time-interval '45 seconds' then return null; end if;

  if verb = 'leave' then
    if room.owner_id=actor then
      delete from neonhain_room_private_v2.rooms where id=room.id;
    else
      delete from neonhain_room_private_v2.members where room_id=room.id and user_id=actor;
      update neonhain_room_private_v2.rooms set version=version+1 where id=room.id;
    end if;
    return 'true'::jsonb;
  end if;

  if incoming_pose is not null then
    if jsonb_typeof(incoming_pose)<>'object'
      or (incoming_pose - array['x','z','heading','mode','sequence']::text[])<>'{}'::jsonb
      or jsonb_typeof(incoming_pose->'x') is distinct from 'number'
      or jsonb_typeof(incoming_pose->'z') is distinct from 'number'
      or jsonb_typeof(incoming_pose->'heading') is distinct from 'number'
      or jsonb_typeof(incoming_pose->'sequence') is distinct from 'number'
      or coalesce(incoming_pose->>'mode','') not in ('car','foot') then return null; end if;
    if abs((incoming_pose->>'x')::numeric)>1500 or abs((incoming_pose->>'z')::numeric)>1500
      or abs((incoming_pose->>'heading')::numeric)>pi()
      or (incoming_pose->>'sequence')::numeric not between 0 and 2000000000
      or (incoming_pose->>'sequence')::numeric<>trunc((incoming_pose->>'sequence')::numeric)
      then return null; end if;
    if member.last_pose_at is null or member.last_pose_at<=at_time-interval '450 milliseconds' then
      -- Server publication sequence, not a client-provided authority.
      incoming_pose := jsonb_set(incoming_pose,'{sequence}',
        to_jsonb(least(room.version+1,2000000000)));
      update neonhain_room_private_v2.members set pose=incoming_pose,last_pose_at=at_time
        where room_id=room.id and user_id=actor;
      room.version := room.version+1;
    end if;
  end if;
  -- Polling faster than the supported cadence cannot keep extending the DB writes.
  if member.heartbeat<=at_time-interval '450 milliseconds' or incoming_pose is not null
    and room.version<>(select version from neonhain_room_private_v2.rooms where id=room.id) then
    update neonhain_room_private_v2.members set heartbeat=at_time where room_id=room.id and user_id=actor;
    update neonhain_room_private_v2.rooms set expires_at=at_time+interval '15 minutes',
      version=room.version where id=room.id;
  end if;
  return jsonb_build_object('version',room.version,'peers',coalesce(
    (select jsonb_agg(m.pose || jsonb_build_object('slot',m.slot) order by m.slot)
      from neonhain_room_private_v2.members m
      where m.room_id=room.id and m.user_id<>actor and m.pose is not null
        and m.heartbeat>at_time-interval '8 seconds'
        and m.last_pose_at>at_time-interval '8 seconds'),'[]'::jsonb));
end;
$$;
revoke all on function neonhain_room_private_v2.run(jsonb) from public, anon, authenticated;
grant execute on function neonhain_room_private_v2.run(jsonb) to authenticated;

create function public.neonhain_room_v2(p_operation jsonb) returns jsonb
language sql security invoker set search_path = pg_catalog
as $$ select neonhain_room_private_v2.run(p_operation); $$;
revoke all on function public.neonhain_room_v2(jsonb) from public, anon, authenticated;
grant execute on function public.neonhain_room_v2(jsonb) to authenticated;
commit;
