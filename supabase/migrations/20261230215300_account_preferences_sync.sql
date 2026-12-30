-- Additive, private per-account cosmetic/model preferences; no provider credentials or arbitrary local data.
create table public.alo_account_preferences (
  user_id uuid not null references auth.users(id) on delete cascade,
  key text not null,
  value jsonb not null,
  revision bigint not null default 1 check (revision between 1 and 9007199254740991),
  updated_at timestamptz not null default now(),
  primary key(user_id, key),
  constraint alo_account_preferences_value check (coalesce(case key
    when 'mira-model' then jsonb_typeof(value) = 'string' and value #>> '{}' in
      ('auto','gemini-4-hydrogen','gemini-3.1-flash-lite','openrouter/free')
    when 'mira-gemini-mode' then jsonb_typeof(value) = 'string' and value #>> '{}' in
      ('auto','gemini-4-hydrogen','gemini-3.1-flash-lite')
    when 'mira-mascot' then jsonb_typeof(value) = 'string' and value #>> '{}' in
      ('pixel','orbit','nova','mochi','koa','pip','flux','axel','terra','luna','drako')
    when 'mira-reply' then jsonb_typeof(value) = 'object'
      and value ?& array['length','language']
      and value - array['length','language','address','tone'] = '{}'::jsonb
      and value->>'length' in ('standard','short','detailed')
      and value->>'language' in ('de','en')
      and (not value ? 'address' or (jsonb_typeof(value->'address') = 'string' and value->>'address' in ('informal','formal','neutral')))
      and (not value ? 'tone' or (jsonb_typeof(value->'tone') = 'string' and value->>'tone' in ('friendly','focused','professional')))
    when 'profile-look' then case when jsonb_typeof(value) = 'object'
      and jsonb_typeof(value->'place') = 'number' then
      value ?& array['banner','frame','place','picture']
      and value - array['banner','frame','place','picture'] = '{}'::jsonb
      and jsonb_typeof(value->'frame') = 'boolean'
      and (value->>'place')::numeric between 0 and 100
      and jsonb_typeof(value->'picture') = 'string'
      and char_length(value->>'picture') <= 600000
      and ((value->>'picture') = '' or (value->>'picture') ~ '^data:image/jpeg;base64,[A-Za-z0-9+/]+={0,2}$')
      and (case when jsonb_typeof(value->'banner') = 'number' then
        (value->>'banner')::numeric in (0,1,2,3,4,5)
        else value->'banner' = '"own"'::jsonb and value->>'picture' <> '' end)
      else false end
    else false end, false))
);
alter table public.alo_account_preferences enable row level security;
revoke all on public.alo_account_preferences from public, anon, authenticated;
grant select, insert, update on public.alo_account_preferences to authenticated;
create policy alo_account_preferences_select on public.alo_account_preferences
  for select to authenticated using ((select auth.uid()) = user_id and (select auth.jwt()->>'is_anonymous') is distinct from 'true');
create policy alo_account_preferences_insert on public.alo_account_preferences
  for insert to authenticated with check ((select auth.uid()) = user_id and (select auth.jwt()->>'is_anonymous') is distinct from 'true');
create policy alo_account_preferences_update on public.alo_account_preferences
  for update to authenticated using ((select auth.uid()) = user_id and (select auth.jwt()->>'is_anonymous') is distinct from 'true')
  with check ((select auth.uid()) = user_id and (select auth.jwt()->>'is_anonymous') is distinct from 'true');

create function public.alo_account_preferences_revision() returns trigger
language plpgsql security invoker set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    new.revision := 1;
  else
    if new.user_id <> old.user_id or new.key <> old.key then
      raise exception 'Preference identity cannot change' using errcode = '22023';
    end if;
    new.revision := old.revision + 1;
  end if;
  new.updated_at := now();
  return new;
end;
$$;
revoke all on function public.alo_account_preferences_revision() from public, anon, authenticated;
create trigger alo_account_preferences_revision before insert or update on public.alo_account_preferences
for each row execute function public.alo_account_preferences_revision();

-- Compare-and-set: no cross-device overwrite of a newer value and no stale session writes into a different owner.
create function public.alo_save_account_preference(p_expected_user uuid, p_key text, p_value jsonb, p_expected_revision bigint)
returns bigint language plpgsql security invoker set search_path = '' as $$
declare v_revision bigint;
begin
  if auth.uid() is distinct from p_expected_user or auth.uid() is null or auth.jwt()->>'is_anonymous' = 'true' then
    raise exception 'Account changed' using errcode = '42501';
  end if;
  if p_expected_revision = 0 then
    insert into public.alo_account_preferences(user_id,key,value)
      values (p_expected_user,p_key,p_value) on conflict (user_id,key) do nothing returning revision into v_revision;
  else
    update public.alo_account_preferences set value=p_value
      where user_id=p_expected_user and key=p_key and revision=p_expected_revision returning revision into v_revision;
  end if;
  return coalesce(v_revision,0);
end;
$$;
revoke all on function public.alo_save_account_preference(uuid,text,jsonb,bigint) from public, anon;
grant execute on function public.alo_save_account_preference(uuid,text,jsonb,bigint) to authenticated;
