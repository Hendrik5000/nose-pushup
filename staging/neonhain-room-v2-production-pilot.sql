-- Production pilot proposal, default OFF. Do not execute without separate reviewed approval.
-- Additive alternative to staging/neonhain-room-v2.sql, not to be run after it in the same schema.
begin;
do $$ begin
  if to_regprocedure('public.alo_blocked(uuid,uuid)') is null then
    raise exception 'Neonhain requires the verified Alo blocked-contact guard';
  end if;
end $$;
create schema neonhain_room_private_v2;
revoke all on schema neonhain_room_private_v2 from public, anon, authenticated, service_role;
grant usage on schema neonhain_room_private_v2 to authenticated;

-- Explicit administrator-only activation. Empty allowlist, no account IDs seeded.
-- The DB-level gate protects direct RPCs even when an app/server flag is bypassed.
create table neonhain_room_private_v2.pilot_config (
  singleton boolean primary key default true check(singleton),
  enabled boolean not null default false,
  activated_at timestamptz,
  enabled_until timestamptz,
  generation uuid not null default gen_random_uuid(),
  sync_budget_left integer not null default 0 check(sync_budget_left between 0 and 4000),
  check (not enabled or (activated_at is not null and enabled_until is not null
    and enabled_until>activated_at and enabled_until<=activated_at+interval '15 minutes'))
);
insert into neonhain_room_private_v2.pilot_config default values;
create table neonhain_room_private_v2.pilot_members (
  slot smallint primary key check(slot between 1 and 2),
  user_id uuid not null unique references auth.users(id) on delete cascade
);
create table neonhain_room_private_v2.status_gate (
  user_id uuid primary key references auth.users(id) on delete cascade,
  next_at timestamptz not null
);
alter table neonhain_room_private_v2.pilot_config enable row level security;
alter table neonhain_room_private_v2.pilot_members enable row level security;
alter table neonhain_room_private_v2.status_gate enable row level security;

-- A new activation invalidates every old room/lease, including a same-timestamp
-- disable/re-enable. Budget decrement alone never changes the generation.
create function neonhain_room_private_v2.rotate_pilot_generation() returns trigger
language plpgsql set search_path=pg_catalog as $$
begin
  if new.enabled and (not old.enabled or new.activated_at is distinct from old.activated_at
    or new.enabled_until is distinct from old.enabled_until) then
    new.generation:=gen_random_uuid();
  end if;
  return new;
end;
$$;
revoke all on function neonhain_room_private_v2.rotate_pilot_generation()
  from public, anon, authenticated, service_role;
create trigger rotate_pilot_generation before update on neonhain_room_private_v2.pilot_config
  for each row execute function neonhain_room_private_v2.rotate_pilot_generation();

-- Any allowlist edit is an immediate DB rollback, serialized with active
-- operations via the config row. A new explicit activation rotates generation.
create function neonhain_room_private_v2.disable_after_pilot_members_change() returns trigger
language plpgsql security definer set search_path=pg_catalog as $$
begin
  update neonhain_room_private_v2.pilot_config
    set enabled=false,sync_budget_left=0 where singleton and enabled;
  return null;
end;
$$;
revoke all on function neonhain_room_private_v2.disable_after_pilot_members_change()
  from public, anon, authenticated, service_role;
create trigger disable_after_pilot_members_change
  after insert or update or delete or truncate on neonhain_room_private_v2.pilot_members
  for each statement execute function neonhain_room_private_v2.disable_after_pilot_members_change();

create table neonhain_room_private_v2.rooms (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (code ~ '^[A-HJ-NP-Z2-9]{8}$'),
  owner_id uuid not null unique references auth.users(id) on delete cascade,
  expires_at timestamptz not null,
  hard_expires_at timestamptz not null check(expires_at<=hard_expires_at),
  pilot_generation uuid not null,
  pilot_slot boolean not null default true unique check(pilot_slot),
  version bigint not null default 0
);
create index on neonhain_room_private_v2.rooms(expires_at);
create table neonhain_room_private_v2.members (
  room_id uuid not null references neonhain_room_private_v2.rooms(id) on delete cascade,
  user_id uuid not null unique references auth.users(id) on delete cascade,
  lease uuid not null default gen_random_uuid(),
  slot smallint not null check (slot between 1 and 2),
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
create table neonhain_room_private_v2.sync_gate (
  user_id uuid primary key references auth.users(id) on delete cascade,
  next_at timestamptz not null
);
alter table neonhain_room_private_v2.sync_gate enable row level security;
alter table neonhain_room_private_v2.rooms enable row level security;
alter table neonhain_room_private_v2.members enable row level security;
alter table neonhain_room_private_v2.join_limit enable row level security;
revoke all on all tables in schema neonhain_room_private_v2 from public, anon, authenticated, service_role;

create function neonhain_room_private_v2.run(op jsonb) returns jsonb
language plpgsql security definer set search_path = pg_catalog
as $$
declare
  actor uuid := auth.uid();
  verb text := op->>'action';
  at_time timestamptz := clock_timestamp();
  room neonhain_room_private_v2.rooms%rowtype;
  pilot neonhain_room_private_v2.pilot_config%rowtype;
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
  if verb is null or verb not in ('status','create','join','sync','leave') then return null; end if;
  if (op - case verb
      when 'status' then array['action','expected_owner']::text[]
      when 'create' then array['action','expected_owner']::text[]
      when 'join' then array['action','expected_owner','code']::text[]
      when 'sync' then array['action','expected_owner','room','lease','pose']::text[]
      else array['action','expected_owner','room','lease']::text[]
      end) <> '{}'::jsonb then return null; end if;

  -- Fail closed before any room lock, peer read or membership write. Exactly two
  -- explicitly approved pilot accounts are required and no account IDs are seeded.
  select c.* into pilot from neonhain_room_private_v2.pilot_config c where c.singleton
    and c.enabled and c.activated_at<=at_time and c.enabled_until>at_time
    and c.sync_budget_left>0;
  if not found or not exists
    (select 1 from neonhain_room_private_v2.pilot_members p where p.user_id=actor)
    or (select count(*) from neonhain_room_private_v2.pilot_members)<>2 then
    return case when verb='status' then 'false'::jsonb else null end;
  end if;
  if verb='status' then
    -- Read-only API result, with independent five-second admission for the
    -- two allowed accounts; a UI check cannot consume a gameplay sync slot.
    if not pg_try_advisory_xact_lock(hashtextextended(actor::text,702)) then
      return jsonb_build_object('retry_after_ms',500);
    end if;
    at_time:=clock_timestamp();
    if exists (select 1 from neonhain_room_private_v2.status_gate g
      where g.user_id=actor and g.next_at>at_time) then
      return jsonb_build_object('retry_after_ms',500);
    end if;
    insert into neonhain_room_private_v2.status_gate(user_id,next_at)
      values(actor,at_time+interval '5 seconds')
      on conflict (user_id) do update set next_at=excluded.next_at;
    return to_jsonb(exists (select 1 from neonhain_room_private_v2.pilot_config c
      where c.singleton and c.enabled and c.activated_at<=at_time and c.enabled_until>at_time
      and c.sync_budget_left>0 and c.generation=pilot.generation)
      and exists (select 1 from neonhain_room_private_v2.pilot_members p where p.user_id=actor)
      and (select count(*) from neonhain_room_private_v2.pilot_members)=2);
  end if;

  -- One in-flight operation per account, before any room row lock. Leave waits for
  -- the bounded SQL transaction so it can reliably close the caller's own lease.
  if verb='leave' then
    perform pg_advisory_xact_lock(hashtextextended(actor::text,701));
  elsif not pg_try_advisory_xact_lock(hashtextextended(actor::text,701)) then
    return jsonb_build_object('retry_after_ms',500);
  end if;
  at_time := clock_timestamp();
  if verb in ('sync','leave') then
    if coalesce(op->>'room','') !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
      or coalesce(op->>'lease','') !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
      then return null; end if;
    requested_room := (op->>'room')::uuid;
    requested_lease := (op->>'lease')::uuid;
  end if;
  if verb='sync' then
    -- Hard admission: a rejected poll reads only its own tiny indexed gate row;
    -- it cannot take the room lock, read peers, update heartbeat or write a pose.
    if exists (select 1 from neonhain_room_private_v2.sync_gate g
      where g.user_id=actor and g.next_at>at_time) then
      return jsonb_build_object('retry_after_ms',500);
    end if;
    insert into neonhain_room_private_v2.sync_gate(user_id,next_at)
      values(actor,at_time+interval '450 milliseconds')
      on conflict (user_id) do update set next_at=excluded.next_at;
  end if;

  -- Recheck after actor admission, lock config before any room row. Successful
  -- sync admission consumes one of at most 4000 operations in the whole activation,
  -- including forged leases by the two allowed accounts. Rollback waits at most
  -- for a bounded transaction, and no new operation can pass a disabled config.
  at_time:=clock_timestamp();
  if verb='sync' then
    update neonhain_room_private_v2.pilot_config c
      set sync_budget_left=c.sync_budget_left-1
      where c.singleton and c.enabled and c.activated_at<=at_time and c.enabled_until>at_time
        and c.sync_budget_left>0 and c.generation=pilot.generation
      returning c.* into pilot;
  else
    select c.* into pilot from neonhain_room_private_v2.pilot_config c
      where c.singleton and c.enabled and c.activated_at<=at_time and c.enabled_until>at_time
        and c.sync_budget_left>0 and c.generation=pilot.generation for share;
  end if;
  if not found or not exists
    (select 1 from neonhain_room_private_v2.pilot_members p where p.user_id=actor)
    or (select count(*) from neonhain_room_private_v2.pilot_members)<>2 then return null; end if;

  if verb in ('create','join') then
    -- Reject exhausted control callers before cleanup or room locks.
    if exists (select 1 from neonhain_room_private_v2.join_limit l where l.user_id=actor
      and l.started_at>at_time-interval '1 minute' and l.attempts>=8) then return null; end if;
    insert into neonhain_room_private_v2.join_limit as l(user_id,started_at,attempts)
      values(actor,at_time,1)
      on conflict (user_id) do update set
        attempts=case when l.started_at<=at_time-interval '1 minute' then 1
                      else least(l.attempts+1,9) end,
        started_at=case when l.started_at<=at_time-interval '1 minute' then at_time
                        else l.started_at end
      returning attempts into attempt_count;
    if attempt_count>8 then return null; end if;
    delete from neonhain_room_private_v2.rooms
    where id in (select r.id from neonhain_room_private_v2.rooms r
      where r.expires_at <= at_time or r.pilot_generation<>pilot.generation
        order by r.expires_at for update skip locked limit 20);
    delete from neonhain_room_private_v2.join_limit
    where user_id in (select j.user_id from neonhain_room_private_v2.join_limit j
      where j.started_at < at_time - interval '1 day' for update skip locked limit 20);
    delete from neonhain_room_private_v2.sync_gate
    where user_id in (select g.user_id from neonhain_room_private_v2.sync_gate g
      where g.next_at<at_time-interval '1 day' for update skip locked limit 20);
    delete from neonhain_room_private_v2.status_gate
    where user_id in (select g.user_id from neonhain_room_private_v2.status_gate g
      where g.next_at<at_time-interval '1 day' for update skip locked limit 20);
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
    select r.* into room from neonhain_room_private_v2.rooms r where r.owner_id=actor and r.pilot_generation=pilot.generation for update;
    at_time := clock_timestamp();
    if at_time>=pilot.enabled_until then return null; end if;
    if room.id is not null and (room.expires_at<=at_time or not exists
      (select 1 from neonhain_room_private_v2.members m where m.room_id=room.id
        and m.user_id=actor and m.heartbeat>at_time-interval '45 seconds')) then
      delete from neonhain_room_private_v2.rooms where id=room.id;
      room := null;
    end if;
    if room.id is not null then
      -- Explicit reconnect obtains a new lease; a stale tab can no longer sync or close.
      update neonhain_room_private_v2.members set lease=gen_random_uuid(),
        heartbeat=at_time, pose=null, last_pose_at=null
        where room_id=room.id and user_id=actor returning * into member;
      if not found then return null; end if;
      update neonhain_room_private_v2.rooms set expires_at=least(hard_expires_at,at_time+interval '15 minutes'),
        version=version+1 where id=room.id;
      return jsonb_build_object('id',room.id,'code',room.code,'slot',1,'lease',member.lease);
    end if;
    if exists (select 1 from neonhain_room_private_v2.members where user_id=actor) then return null; end if;
    at_time:=clock_timestamp();
    if at_time>=pilot.enabled_until or exists (select 1 from neonhain_room_private_v2.rooms)
      then return null; end if;
    for retry in 1..5 loop
      -- 40 random bits from the first ten UUID hex digits (before version/variant bits).
      entropy := ('x' || left(replace(gen_random_uuid()::text, '-', ''),10))::bit(40)::bigint;
      invite := '';
      for i in 1..8 loop
        invite := invite || substr(symbols, ((entropy & 31)::integer)+1, 1);
        entropy := entropy >> 5;
      end loop;
      insert into neonhain_room_private_v2.rooms(code,owner_id,expires_at,hard_expires_at,pilot_generation)
        values(invite,actor,least(pilot.enabled_until,at_time+interval '15 minutes'),
          least(pilot.enabled_until,at_time+interval '15 minutes'),pilot.generation)
        on conflict do nothing returning * into room;
      if found then exit; end if;
    end loop;
    if room.id is null then return null; end if;
    insert into neonhain_room_private_v2.members(room_id,user_id,slot,heartbeat)
      values(room.id,actor,1,at_time) returning * into member;
    return jsonb_build_object('id',room.id,'code',room.code,'slot',1,'lease',member.lease);
  end if;

  if verb = 'join' then
    invite := op->>'code';
    if invite is null or invite !~ '^[A-HJ-NP-Z2-9]{8}$' then return null; end if;
    select * into room from neonhain_room_private_v2.rooms r
      where r.code=invite and r.expires_at>at_time and r.pilot_generation=pilot.generation for update;
    if not found or room.owner_id=actor then return null; end if;
    at_time := clock_timestamp();
    if room.expires_at<=at_time or not exists
      (select 1 from neonhain_room_private_v2.pilot_members p where p.user_id=room.owner_id)
      or not exists
      (select 1 from neonhain_room_private_v2.members m where m.room_id=room.id
        and m.user_id=room.owner_id and m.heartbeat>at_time-interval '45 seconds') then
      delete from neonhain_room_private_v2.rooms where id=room.id;
      return null;
    end if;
    delete from neonhain_room_private_v2.members m where m.room_id=room.id
      and m.user_id<>room.owner_id and (m.heartbeat<=at_time-interval '45 seconds'
        or not exists (select 1 from neonhain_room_private_v2.pilot_members p where p.user_id=m.user_id)
        or coalesce(public.alo_blocked(room.owner_id,m.user_id),true));
    if found then
      room.version:=room.version+1;
      update neonhain_room_private_v2.rooms set version=room.version where id=room.id;
    end if;
    if exists (select 1 from neonhain_room_private_v2.members m where m.room_id=room.id
      and m.user_id<>actor and coalesce(public.alo_blocked(actor,m.user_id),true)) then
      return null;
    end if;
    select * into member from neonhain_room_private_v2.members m where m.user_id=actor;
    if found then
      if member.room_id<>room.id then return null; end if;
      update neonhain_room_private_v2.members set lease=gen_random_uuid(),heartbeat=at_time,
        pose=null,last_pose_at=null where room_id=room.id and user_id=actor returning * into member;
      update neonhain_room_private_v2.rooms set version=version+1,
        expires_at=least(hard_expires_at,at_time+interval '15 minutes') where id=room.id;
      return jsonb_build_object('id',room.id,'slot',member.slot,'lease',member.lease);
    end if;
    select n::smallint into free_slot from generate_series(2,2) n
      where not exists (select 1 from neonhain_room_private_v2.members m
        where m.room_id=room.id and m.slot=n) order by n limit 1;
    if free_slot is null then return null; end if;
    insert into neonhain_room_private_v2.members(room_id,user_id,slot,heartbeat)
      values(room.id,actor,free_slot,at_time) returning * into member;
    update neonhain_room_private_v2.rooms set version=version+1,
      expires_at=least(hard_expires_at,at_time+interval '15 minutes') where id=room.id;
    return jsonb_build_object('id',room.id,'slot',free_slot,'lease',member.lease);
  end if;

  select r.* into room from neonhain_room_private_v2.rooms r
    join neonhain_room_private_v2.members m on r.id=m.room_id
      and m.user_id=actor and m.lease=requested_lease
    where r.id=requested_room and r.expires_at>at_time and r.pilot_generation=pilot.generation for update of r;
  if not found then return null; end if;
  at_time := clock_timestamp();
  if room.expires_at<=at_time or not exists
    (select 1 from neonhain_room_private_v2.pilot_members p where p.user_id=room.owner_id)
    or not exists
    (select 1 from neonhain_room_private_v2.members m where m.room_id=room.id
      and m.user_id=room.owner_id and m.heartbeat>at_time-interval '45 seconds') then
    delete from neonhain_room_private_v2.rooms where id=room.id;
    return null;
  end if;
  -- Host blocks either direction remove the guest's membership. Other blocked
  -- guest pairs remain mutually invisible, without revealing which person blocked.
  delete from neonhain_room_private_v2.members m where m.room_id=room.id
    and m.user_id<>room.owner_id and (
      not exists(select 1 from neonhain_room_private_v2.pilot_members p where p.user_id=m.user_id)
      or coalesce(public.alo_blocked(room.owner_id,m.user_id),true));
  if found then
    room.version:=room.version+1;
    update neonhain_room_private_v2.rooms set version=room.version where id=room.id;
  end if;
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
      or abs((incoming_pose->>'heading')::numeric)>3.141592653589793
      or (incoming_pose->>'sequence')::numeric not between 0 and 2000000000
      or (incoming_pose->>'sequence')::numeric<>trunc((incoming_pose->>'sequence')::numeric)
      then return null; end if;
    if member.last_pose_at is null or member.last_pose_at<=at_time-interval '450 milliseconds' then
      -- Server publication sequence, not a client-provided authority.
      -- Canonical fixed precision; clamp angle after rounding so a valid Math.PI
      -- never turns into an out-of-range value in the JS renderer.
      incoming_pose := jsonb_build_object(
        'x',round((incoming_pose->>'x')::numeric,3),
        'z',round((incoming_pose->>'z')::numeric,3),
        'heading',greatest(-3.141592653589793::numeric,
          least(3.141592653589793::numeric,round((incoming_pose->>'heading')::numeric,6))),
        'mode',incoming_pose->>'mode',
        'sequence',least(room.version+1,2000000000));

      update neonhain_room_private_v2.members set pose=incoming_pose,last_pose_at=at_time
        where room_id=room.id and user_id=actor;
      room.version := room.version+1;
    end if;
  end if;
  -- Polling faster than the supported cadence cannot keep extending the DB writes.
  if member.heartbeat<=at_time-interval '450 milliseconds' or incoming_pose is not null
    and room.version<>(select version from neonhain_room_private_v2.rooms where id=room.id) then
    update neonhain_room_private_v2.members set heartbeat=at_time where room_id=room.id and user_id=actor;
    update neonhain_room_private_v2.rooms set expires_at=least(hard_expires_at,at_time+interval '15 minutes'),
      version=room.version where id=room.id;
  end if;
  return jsonb_build_object('version',room.version,'peers',coalesce(
    (select jsonb_agg(m.pose || jsonb_build_object('slot',m.slot) order by m.slot)
      from neonhain_room_private_v2.members m
      where m.room_id=room.id and m.user_id<>actor and m.pose is not null
        and m.heartbeat>at_time-interval '8 seconds'
        and m.last_pose_at>at_time-interval '8 seconds'
        and exists (select 1 from neonhain_room_private_v2.pilot_members p where p.user_id=m.user_id)
        and not coalesce(public.alo_blocked(actor,m.user_id),true)),'[]'::jsonb));
end;
$$;
revoke all on function neonhain_room_private_v2.run(jsonb) from public, anon, authenticated, service_role;
grant execute on function neonhain_room_private_v2.run(jsonb) to authenticated;

create function public.neonhain_room_v2(p_operation jsonb) returns jsonb
language sql security invoker set search_path = pg_catalog
as $$ select neonhain_room_private_v2.run(p_operation); $$;
revoke all on function public.neonhain_room_v2(jsonb) from public, anon, authenticated, service_role;
grant execute on function public.neonhain_room_v2(jsonb) to authenticated;
commit;
