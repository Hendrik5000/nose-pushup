-- Isolated test schema only. Do not copy into automatic migrations or apply to Alo production.
begin;
create schema neonhain_room_private;
revoke all on schema neonhain_room_private from public, anon, authenticated;
grant usage on schema neonhain_room_private to authenticated;

create table neonhain_room_private.rooms (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  owner_id uuid not null unique references auth.users(id) on delete cascade,
  expires_at timestamptz not null,
  version bigint not null default 0
);
create index on neonhain_room_private.rooms(expires_at);
create table neonhain_room_private.members (
  room_id uuid not null references neonhain_room_private.rooms(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  slot smallint not null check (slot between 1 and 4),
  heartbeat timestamptz not null,
  last_pose_at timestamptz,
  pose jsonb,
  primary key(room_id,user_id),
  unique(room_id,slot)
);
create table neonhain_room_private.join_limit (
  user_id uuid primary key references auth.users(id) on delete cascade,
  started_at timestamptz not null,
  attempts integer not null
);
alter table neonhain_room_private.rooms enable row level security;
alter table neonhain_room_private.members enable row level security;
alter table neonhain_room_private.join_limit enable row level security;
revoke all on all tables in schema neonhain_room_private from public, anon, authenticated;

create function neonhain_room_private.run(op jsonb) returns jsonb
language plpgsql security definer set search_path = pg_catalog
as $$
declare
  actor uuid := auth.uid();
  verb text := op->>'action';
  at_time timestamptz := clock_timestamp();
  room neonhain_room_private.rooms%rowtype;
  member neonhain_room_private.members%rowtype;
  invite text;
  free_slot smallint;
  attempt_count integer;
  incoming_pose jsonb := op->'pose';
  requested_room uuid;
begin
  if actor is null or (auth.jwt()->>'is_anonymous') is distinct from 'false' then
    raise exception 'Sign-in required' using errcode = '42501';
  end if;
  if op is null or jsonb_typeof(op) <> 'object' or octet_length(op::text) > 1024 then
    return null;
  end if;

  if verb = 'create' then
    perform pg_advisory_xact_lock(hashtextextended(actor::text, 701));
    delete from neonhain_room_private.rooms
    where id in (select r.id from neonhain_room_private.rooms r
      where r.expires_at <= at_time order by r.expires_at for update skip locked limit 20);
    delete from neonhain_room_private.join_limit
    where user_id in (select j.user_id from neonhain_room_private.join_limit j
      where j.started_at < at_time - interval '1 day' for update skip locked limit 20);
    select * into room from neonhain_room_private.rooms r where r.owner_id = actor for update;
    if found and room.expires_at <= at_time then
      delete from neonhain_room_private.rooms where id = room.id;
      room := null;
    end if;
    if room.id is not null then
      return jsonb_build_object('id', room.id, 'code', room.code, 'slot', 1);
    end if;
    for retry in 1..5 loop
      -- Eight random, phone-friendly characters; UUID comes from Postgres itself.
      invite := upper(translate(left(replace(gen_random_uuid()::text, '-', ''), 8), '01', 'gh'));
      insert into neonhain_room_private.rooms(code, owner_id, expires_at)
        values (invite, actor, at_time + interval '15 minutes')
        on conflict (code) do nothing returning * into room;
      if found then exit; end if;
    end loop;
    if room.id is null then return null; end if;
    insert into neonhain_room_private.members(room_id,user_id,slot,heartbeat)
      values(room.id,actor,1,at_time);
    return jsonb_build_object('id', room.id, 'code', room.code, 'slot', 1);
  end if;

  if verb = 'join' then
    insert into neonhain_room_private.join_limit as l(user_id,started_at,attempts)
      values(actor, at_time, 1)
      on conflict (user_id) do update set
        attempts = case when l.started_at <= at_time - interval '1 minute' then 1
                        else least(l.attempts + 1, 9) end,
        started_at = case when l.started_at <= at_time - interval '1 minute' then at_time
                          else l.started_at end
      returning attempts into attempt_count;
    if attempt_count > 8 then return null; end if;
    invite := op->>'code';
    if invite is null or invite !~ '^[A-HJ-NP-Z2-9]{8}$' then return null; end if;
    select * into room from neonhain_room_private.rooms r
      where r.code = invite and r.expires_at > at_time for update;
    if not found then return null; end if;
    select * into member from neonhain_room_private.members m
      where m.room_id = room.id and m.user_id = actor;
    if found then
      -- Rejoining refreshes presence but never allocates a different slot.
      update neonhain_room_private.members set heartbeat = at_time
        where room_id = room.id and user_id = actor;
      return jsonb_build_object('id', room.id, 'slot', member.slot);
    end if;
    delete from neonhain_room_private.members
      where room_id = room.id and user_id <> room.owner_id
        and heartbeat < at_time - interval '45 seconds';
    select n::smallint into free_slot from generate_series(2, 4) n
      where not exists (select 1 from neonhain_room_private.members m
        where m.room_id = room.id and m.slot = n) order by n limit 1;
    if free_slot is null then return null; end if;
    insert into neonhain_room_private.members(room_id,user_id,slot,heartbeat)
      values(room.id,actor,free_slot,at_time);
    update neonhain_room_private.rooms set version = version + 1,
      expires_at = at_time + interval '15 minutes' where id = room.id;
    return jsonb_build_object('id', room.id, 'slot', free_slot);
  end if;

  if verb is null or verb not in ('sync','leave') or coalesce(op->>'room','') !~
      '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then return null; end if;
  requested_room := (op->>'room')::uuid;
  select r.* into room from neonhain_room_private.rooms r
    join neonhain_room_private.members m on r.id = m.room_id and m.user_id = actor
    where r.id = requested_room and r.expires_at > at_time for update of r;
  if not found then return null; end if;
  select * into member from neonhain_room_private.members
    where room_id = room.id and user_id = actor;
  if not found then return null; end if;

  if verb = 'leave' then
    if room.owner_id = actor then
      delete from neonhain_room_private.rooms where id = room.id;
    else
      delete from neonhain_room_private.members where room_id = room.id and user_id = actor;
      update neonhain_room_private.rooms set version = version + 1 where id = room.id;
    end if;
    return 'true'::jsonb;
  end if;

  if incoming_pose is not null then
    if jsonb_typeof(incoming_pose) <> 'object' then return null; end if;
    if (incoming_pose - array['x','z','heading','mode','sequence']::text[]) <> '{}'::jsonb
      or jsonb_typeof(incoming_pose->'x') is distinct from 'number'
      or jsonb_typeof(incoming_pose->'z') is distinct from 'number'
      or jsonb_typeof(incoming_pose->'heading') is distinct from 'number'
      or jsonb_typeof(incoming_pose->'sequence') is distinct from 'number'
      or coalesce(incoming_pose->>'mode', '') not in ('car','foot') then return null; end if;
    if abs((incoming_pose->>'x')::numeric) > 1500 or abs((incoming_pose->>'z')::numeric) > 1500
      or abs((incoming_pose->>'heading')::numeric) > pi()
      or (incoming_pose->>'sequence')::numeric not between 0 and 2000000000
      or (incoming_pose->>'sequence')::numeric <> trunc((incoming_pose->>'sequence')::numeric) then return null; end if;
    -- Server publication sequence remains monotonic if a browser reconnects.
    if member.last_pose_at is null or member.last_pose_at <= at_time - interval '220 milliseconds' then
      incoming_pose := jsonb_set(incoming_pose, '{sequence}',
        to_jsonb(least(coalesce((member.pose->>'sequence')::bigint, -1) + 1, 2000000000)));
      update neonhain_room_private.members set pose = incoming_pose, last_pose_at = at_time
        where room_id = room.id and user_id = actor;
      room.version := room.version + 1;
    end if;
  end if;
  update neonhain_room_private.members set heartbeat = at_time
    where room_id = room.id and user_id = actor;
  update neonhain_room_private.rooms set expires_at = at_time + interval '15 minutes',
    version = room.version where id = room.id;
  return jsonb_build_object('version', room.version, 'peers', coalesce(
    (select jsonb_agg(m.pose || jsonb_build_object('slot', m.slot) order by m.slot)
      from neonhain_room_private.members m
      where m.room_id = room.id and m.user_id <> actor and m.pose is not null
        and m.heartbeat > at_time - interval '8 seconds'), '[]'::jsonb));
end;
$$;
revoke all on function neonhain_room_private.run(jsonb) from public, anon, authenticated;
grant execute on function neonhain_room_private.run(jsonb) to authenticated;

create function public.neonhain_room(p_operation jsonb) returns jsonb
language sql security invoker set search_path = pg_catalog
as $$ select neonhain_room_private.run(p_operation); $$;
revoke all on function public.neonhain_room(jsonb) from public, anon, authenticated;
grant execute on function public.neonhain_room(jsonb) to authenticated;
commit;
