-- Remember only the identifier of an explicitly removed note, never its text.
-- This prevents an older device from inserting that same note again.
do $preflight$
begin
  if to_regnamespace('alo_mira_memory_private') is null
    or to_regclass('public.mira_memory_notes') is null then
    raise exception 'Mira memory save owner guard must be installed first';
  end if;
end;
$preflight$;

create table alo_mira_memory_private.deleted_note_ids (
  user_id uuid not null references auth.users(id) on delete cascade,
  note_id text not null check (char_length(note_id) between 1 and 100),
  deleted_at timestamptz not null default now(),
  primary key(user_id,note_id)
);
alter table alo_mira_memory_private.deleted_note_ids enable row level security;
revoke all on alo_mira_memory_private.deleted_note_ids from public,anon,authenticated,service_role;

create table alo_mira_memory_private.clear_operations (
  user_id uuid not null references auth.users(id) on delete cascade,
  operation_id text not null check (char_length(operation_id) between 1 and 100),
  cleared_at timestamptz not null default now(),
  primary key(user_id,operation_id)
);
alter table alo_mira_memory_private.clear_operations enable row level security;
revoke all on alo_mira_memory_private.clear_operations from public,anon,authenticated,service_role;

create function alo_mira_memory_private.record_note_delete()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  -- Account deletion can cascade through the notes; do not make a new record for a removed account.
  perform pg_advisory_xact_lock(hashtextextended(old.user_id::text,0));
  if char_length(old.id) between 1 and 100 and exists (select 1 from auth.users u where u.id=old.user_id) then
    insert into alo_mira_memory_private.deleted_note_ids(user_id,note_id)
      values(old.user_id,old.id) on conflict do nothing;
  end if;
  return old;
end;
$$;
revoke all on function alo_mira_memory_private.record_note_delete() from public,anon,authenticated,service_role;

create function alo_mira_memory_private.reject_deleted_note()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform pg_advisory_xact_lock(hashtextextended(new.user_id::text,0));
  if exists(select 1 from alo_mira_memory_private.deleted_note_ids d
    where d.user_id=new.user_id and d.note_id=new.id) then
    raise exception 'Memory note was deleted' using errcode='23514';
  end if;
  return new;
end;
$$;
revoke all on function alo_mira_memory_private.reject_deleted_note() from public,anon,authenticated,service_role;

create trigger alo_memory_record_delete after delete on public.mira_memory_notes
  for each row execute function alo_mira_memory_private.record_note_delete();
create trigger alo_memory_reject_deleted before insert on public.mira_memory_notes
  for each row execute function alo_mira_memory_private.reject_deleted_note();

create function alo_mira_memory_private.require_owner(p_expected_user uuid)
returns uuid language plpgsql stable security definer set search_path = '' as $$
declare me uuid := auth.uid();
begin
  if me is null or not coalesce(public.is_registered_user(),false) or p_expected_user is distinct from me then
    raise exception 'not_allowed' using errcode='42501';
  end if;
  return me;
end;
$$;
revoke all on function alo_mira_memory_private.require_owner(uuid) from public,anon,authenticated,service_role;

create function alo_mira_memory_private.deleted_ids(p_expected_user uuid,p_ids text[])
returns text[] language plpgsql stable security definer set search_path = '' as $$
declare me uuid := alo_mira_memory_private.require_owner(p_expected_user);
begin
  if p_ids is null or cardinality(p_ids)>40 or exists(select 1 from unnest(p_ids) id where id is null or char_length(id) not between 1 and 100) then
    raise exception 'Invalid memory IDs' using errcode='22023';
  end if;
  return coalesce((select array_agg(d.note_id order by d.note_id) from alo_mira_memory_private.deleted_note_ids d
    where d.user_id=me and d.note_id=any(p_ids)),array[]::text[]);
end;
$$;
revoke all on function alo_mira_memory_private.deleted_ids(uuid,text[]) from public,anon,authenticated,service_role;
grant execute on function alo_mira_memory_private.deleted_ids(uuid,text[]) to authenticated;

create function alo_mira_memory_private.delete_notes(p_expected_user uuid,p_ids text[],p_clear_id text)
returns boolean language plpgsql security definer set search_path = '' as $$
declare me uuid := alo_mira_memory_private.require_owner(p_expected_user); first_clear boolean := false;
begin
  if p_ids is null or cardinality(p_ids)>40 or (p_clear_id is not null and char_length(p_clear_id) not between 1 and 100) or exists(select 1 from unnest(p_ids) id where id is null or char_length(id) not between 1 and 100) then
    raise exception 'Invalid memory IDs' using errcode='22023';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(me::text,0));
  -- Also remember explicit local-only IDs. The trigger remembers the IDs of all actually deleted rows.
  insert into alo_mira_memory_private.deleted_note_ids(user_id,note_id)
    select me,id from unnest(p_ids) id on conflict do nothing;
  if p_clear_id is not null then
    insert into alo_mira_memory_private.clear_operations(user_id,operation_id)
      values(me,p_clear_id) on conflict do nothing returning true into first_clear;
  end if;
  -- Retrying a previously acknowledged clear must not delete subsequently created notes.
  delete from public.mira_memory_notes n where n.user_id=me and (coalesce(first_clear,false) or n.id=any(p_ids));
  return true;
end;
$$;
revoke all on function alo_mira_memory_private.delete_notes(uuid,text[],text) from public,anon,authenticated,service_role;
grant execute on function alo_mira_memory_private.delete_notes(uuid,text[],text) to authenticated;

create function public.mira_memory_deleted_ids_for_owner(p_expected_user uuid,p_ids text[])
returns text[] language sql stable security invoker set search_path = '' as $$
  select alo_mira_memory_private.deleted_ids(p_expected_user,p_ids);
$$;
revoke all on function public.mira_memory_deleted_ids_for_owner(uuid,text[]) from public,anon,authenticated,service_role;
grant execute on function public.mira_memory_deleted_ids_for_owner(uuid,text[]) to authenticated;

create function public.mira_memory_delete_for_owner(p_expected_user uuid,p_ids text[],p_clear_id text)
returns boolean language sql security invoker set search_path = '' as $$
  select alo_mira_memory_private.delete_notes(p_expected_user,p_ids,p_clear_id);
$$;
revoke all on function public.mira_memory_delete_for_owner(uuid,text[],text) from public,anon,authenticated,service_role;
grant execute on function public.mira_memory_delete_for_owner(uuid,text[],text) to authenticated;

-- Serialize the new save RPC with explicit deletion/clear for the same account.
create or replace function alo_mira_memory_private.save_note(
  p_expected_user uuid,p_id text,p_text text,p_source text,p_created_at timestamptz,p_expected_text text
)
returns boolean language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); saved boolean;
begin
  if me is null or not coalesce(public.is_registered_user(),false) or p_expected_user is distinct from me then
    raise exception 'not_allowed' using errcode='42501';
  end if;
  if p_id is null or char_length(p_id) not between 1 and 100
    or p_text is null or char_length(btrim(p_text)) not between 1 and 280
    or char_length(p_text)>280 or p_source is null or p_source not in ('manual','suggested')
    or p_created_at is null or (p_expected_text is not null and char_length(p_expected_text)>280) then
    raise exception 'Invalid memory note' using errcode='22023';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(me::text,0));
  -- Matching payload retries are idempotent. Explicit edits compare the old
  -- text to prevent an unnoticed replacement from another device.
  if exists (select 1 from public.mira_memory_notes n where n.id=p_id and n.user_id=me
    and n.text=p_text and n.source=p_source) then
    return true;
  end if;
  if p_expected_text is null then
    insert into public.mira_memory_notes(id,user_id,text,source,created_at)
      values(p_id,me,p_text,p_source,p_created_at) on conflict do nothing returning true into saved;
  else
    update public.mira_memory_notes n set text=p_text,source=p_source
      where n.id=p_id and n.user_id=me and n.text=p_expected_text returning true into saved;
  end if;
  return coalesce(saved,false);
end;
$$;

