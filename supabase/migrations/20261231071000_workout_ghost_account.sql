-- Private personal Ghost Mode history; never used for XP, verified competitions or ranks.
do $preflight$
begin
  if to_regclass('public.workouts') is null or to_regclass('public.exercises') is null
    or to_regprocedure('public.is_registered_user()') is null then
    raise exception 'Workout history and registered-user guard must be installed first';
  end if;
end;
$preflight$;

create schema alo_workout_ghost_private;
revoke all on schema alo_workout_ghost_private from public,anon,authenticated,service_role;
grant usage on schema alo_workout_ghost_private to authenticated;

create table alo_workout_ghost_private.sets (
  workout_id uuid primary key references public.workouts(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  exercise_id text not null,
  marks integer[] not null check (cardinality(marks) between 1 and 1000)
);
alter table alo_workout_ghost_private.sets enable row level security;
revoke all on alo_workout_ghost_private.sets from public,anon,authenticated,service_role;
create index workout_ghost_owner_exercise on alo_workout_ghost_private.sets(user_id,exercise_id);

create function alo_workout_ghost_private.require_owner(p_expected_user uuid)
returns uuid language plpgsql stable security definer set search_path = '' as $$
declare me uuid := auth.uid();
begin
  if me is null or p_expected_user is distinct from me or not coalesce(public.is_registered_user(),false) then
    raise exception 'not_allowed' using errcode='42501';
  end if;
  return me;
end;
$$;
revoke all on function alo_workout_ghost_private.require_owner(uuid) from public,anon,authenticated,service_role;

create function alo_workout_ghost_private.save_set(p_expected_user uuid,p_workout_id uuid,p_marks integer[])
returns boolean language plpgsql security definer set search_path = '' as $$
declare
  me uuid := alo_workout_ghost_private.require_owner(p_expected_user);
  source public.workouts%rowtype;
  n integer := cardinality(p_marks);
begin
  if p_workout_id is null or p_marks is null or n not between 1 and 1000
    or array_ndims(p_marks) is distinct from 1 or array_lower(p_marks,1) is distinct from 1
    or p_marks[n] is null or p_marks[n] not between 1 and 86400000
    or exists(select 1 from unnest(p_marks) with ordinality as x(mark,i)
      where x.mark is null or x.mark<0 or (x.i>1 and x.mark < p_marks[(x.i-1)::integer])) then
    raise exception 'Invalid ghost marks' using errcode='22023';
  end if;
  select w.* into source from public.workouts w
    where w.id=p_workout_id and w.user_id=me for key share;
  if not found or source.count is distinct from n or source.duration_ms is null
    or source.duration_ms<=0 or p_marks[n]>source.duration_ms
    or not exists(select 1 from public.exercises e where e.id=source.exercise_id and e.unit<>'seconds') then
    return false;
  end if;
  -- The recorded set is immutable; retried payloads are accepted only when identical.
  insert into alo_workout_ghost_private.sets(workout_id,user_id,exercise_id,marks)
    values(p_workout_id,me,source.exercise_id,p_marks) on conflict(workout_id) do nothing;
  return exists(select 1 from alo_workout_ghost_private.sets g
    where g.workout_id=p_workout_id and g.user_id=me and g.exercise_id=source.exercise_id and g.marks=p_marks);
end;
$$;
revoke all on function alo_workout_ghost_private.save_set(uuid,uuid,integer[]) from public,anon,authenticated,service_role;
grant execute on function alo_workout_ghost_private.save_set(uuid,uuid,integer[]) to authenticated;

create function alo_workout_ghost_private.best_set(p_expected_user uuid,p_exercise_id text)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare me uuid := alo_workout_ghost_private.require_owner(p_expected_user);
begin
  if p_exercise_id is null or char_length(p_exercise_id) not between 1 and 100 then
    raise exception 'Invalid exercise' using errcode='22023';
  end if;
  -- A subsequently modified/deleted workout never becomes a misleading cloud reference.
  return (select jsonb_build_object('date',w.created_at,'marks',g.marks,'workoutId',w.id)
    from alo_workout_ghost_private.sets g
    join public.workouts w on w.id=g.workout_id and w.user_id=g.user_id and w.exercise_id=g.exercise_id
    join public.exercises e on e.id=w.exercise_id and e.unit<>'seconds'
    where g.user_id=me and g.exercise_id=p_exercise_id and cardinality(g.marks)=w.count
      and g.marks[cardinality(g.marks)]<=w.duration_ms
    order by cardinality(g.marks) desc,g.marks[cardinality(g.marks)] asc,w.created_at desc,g.workout_id
    limit 1);
end;
$$;
revoke all on function alo_workout_ghost_private.best_set(uuid,text) from public,anon,authenticated,service_role;
grant execute on function alo_workout_ghost_private.best_set(uuid,text) to authenticated;

create function public.alo_workout_ghost_save_for_owner(p_expected_user uuid,p_workout_id uuid,p_marks integer[])
returns boolean language sql security invoker set search_path = '' as $$
  select alo_workout_ghost_private.save_set(p_expected_user,p_workout_id,p_marks);
$$;
revoke all on function public.alo_workout_ghost_save_for_owner(uuid,uuid,integer[]) from public,anon,authenticated,service_role;
grant execute on function public.alo_workout_ghost_save_for_owner(uuid,uuid,integer[]) to authenticated;

create function public.alo_workout_ghost_best_for_owner(p_expected_user uuid,p_exercise_id text)
returns jsonb language sql stable security invoker set search_path = '' as $$
  select alo_workout_ghost_private.best_set(p_expected_user,p_exercise_id);
$$;
revoke all on function public.alo_workout_ghost_best_for_owner(uuid,text) from public,anon,authenticated,service_role;
grant execute on function public.alo_workout_ghost_best_for_owner(uuid,text) to authenticated;
