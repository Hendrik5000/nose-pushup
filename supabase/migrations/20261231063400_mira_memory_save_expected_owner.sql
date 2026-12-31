-- Existing Mira memory notes deliberately have no UPDATE grant. Provide one
-- owner-checked mutation without granting direct UPDATE or exposing a definer.
do $preflight$
begin
  if to_regclass('public.mira_memory_notes') is null or to_regprocedure('public.is_registered_user()') is null then
    raise exception 'Mira memory schema must be installed before the owner guard';
  end if;
end;
$preflight$;

create schema alo_mira_memory_private;
revoke all on schema alo_mira_memory_private from public,anon,authenticated,service_role;
grant usage on schema alo_mira_memory_private to authenticated;

create function alo_mira_memory_private.save_note(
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
revoke all on function alo_mira_memory_private.save_note(uuid,text,text,text,timestamptz,text) from public,anon,authenticated,service_role;
grant execute on function alo_mira_memory_private.save_note(uuid,text,text,text,timestamptz,text) to authenticated;

create function public.mira_memory_save_for_owner(
  p_expected_user uuid,p_id text,p_text text,p_source text,p_created_at timestamptz,p_expected_text text
)
returns boolean language sql security invoker set search_path = '' as $$
  select alo_mira_memory_private.save_note(p_expected_user,p_id,p_text,p_source,p_created_at,p_expected_text);
$$;
revoke all on function public.mira_memory_save_for_owner(uuid,text,text,text,timestamptz,text) from public,anon,authenticated,service_role;
grant execute on function public.mira_memory_save_for_owner(uuid,text,text,text,timestamptz,text) to authenticated;
