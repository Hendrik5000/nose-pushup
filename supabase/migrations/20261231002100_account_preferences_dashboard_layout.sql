-- Strict, bounded and side-effect-free validator; never reads any account information.
create function public.alo_valid_dashboard_snapshot(snapshot jsonb) returns boolean
language plpgsql immutable strict security invoker set search_path = '' as $$
declare
  page jsonb;
  arrangement jsonb;
  item jsonb;
  page_ids text[] := array[]::text[];
  active_ids text[] := array['default'];
  allowed_ids text[] := array['default','p:space-school','p:space-gym','p:space-gaming','p:space-night'];
  arrangement_ids text[] := array[]::text[];
  widget_ids text[];
  arrangement_id text;
  allowed_widgets constant text[] := array[
    'trainingProgress','readiness','briefing','quickActions','mood','water','notes','microChallenge',
    'streakFreeze','recoveryCal','statsRing','reminder','miniBlock','tiles','pushupHero','weekPlan',
    'weeklyVolume','news','games','nexus','battleStats','dayStats','timetable','suggestions','tasks',
    'week','pet','weeklyReview','aiCoach','challenges','friends','history','exercises'
  ];
begin
  if jsonb_typeof(snapshot) <> 'object' or octet_length(snapshot::text) > 100000
    or not (snapshot ?& array['selected','deviceLayouts','pages','arrangements'])
    or snapshot - array['selected','deviceLayouts','pages','arrangements'] <> '{}'::jsonb
    or jsonb_typeof(snapshot->'selected') is distinct from 'string'
    or jsonb_typeof(snapshot->'deviceLayouts') is distinct from 'boolean'
    or jsonb_typeof(snapshot->'pages') is distinct from 'array'
    or jsonb_typeof(snapshot->'arrangements') is distinct from 'array' then
    return false;
  end if;
  if jsonb_array_length(snapshot->'pages') > 10 or jsonb_array_length(snapshot->'arrangements') > 45 then
    return false;
  end if;
  for page in select value from jsonb_array_elements(snapshot->'pages') loop
    if jsonb_typeof(page) is distinct from 'object'
      or not (page ?& array['id','name','archived'])
      or page - array['id','name','archived'] <> '{}'::jsonb
      or jsonb_typeof(page->'id') is distinct from 'string'
      or (page->>'id') !~ '^p:[a-z0-9-]{1,78}$'
      or (page->>'id') = any(page_ids)
      or jsonb_typeof(page->'name') is distinct from 'string'
      or char_length(page->>'name') > 28
      or (page->>'name') !~ '[^[:space:]]'
      or jsonb_typeof(page->'archived') is distinct from 'boolean' then
      return false;
    end if;
    page_ids := array_append(page_ids,page->>'id');
    allowed_ids := array_append(allowed_ids,page->>'id');
    if page->'archived' = 'false'::jsonb then
      active_ids := array_append(active_ids,page->>'id');
    end if;
  end loop;
  if cardinality(active_ids) > 5 or not ((snapshot->>'selected') = any(active_ids)) then
    return false;
  end if;
  for arrangement in select value from jsonb_array_elements(snapshot->'arrangements') loop
    if jsonb_typeof(arrangement) is distinct from 'object'
      or not (arrangement ?& array['page','viewport','items'])
      or arrangement - array['page','viewport','items'] <> '{}'::jsonb
      or jsonb_typeof(arrangement->'page') is distinct from 'string'
      or not ((arrangement->>'page') = any(allowed_ids))
      or jsonb_typeof(arrangement->'viewport') is distinct from 'string'
      or (arrangement->>'viewport') not in ('shared','phone','wide')
      or jsonb_typeof(arrangement->'items') is distinct from 'array' then
      return false;
    end if;
    if jsonb_array_length(arrangement->'items') > cardinality(allowed_widgets) then return false; end if;
    arrangement_id := (arrangement->>'page') || '@' || (arrangement->>'viewport');
    if arrangement_id = any(arrangement_ids) then return false; end if;
    arrangement_ids := array_append(arrangement_ids,arrangement_id);
    widget_ids := array[]::text[];
    for item in select value from jsonb_array_elements(arrangement->'items') loop
      if jsonb_typeof(item) is distinct from 'object'
        or not (item ?& array['id','size'])
        or item - array['id','size'] <> '{}'::jsonb
        or jsonb_typeof(item->'id') is distinct from 'string'
        or not ((item->>'id') = any(allowed_widgets))
        or (item->>'id') = any(widget_ids)
        or jsonb_typeof(item->'size') is distinct from 'string'
        or (item->>'size') not in ('sm','md','lg') then
        return false;
      end if;
      widget_ids := array_append(widget_ids,item->>'id');
    end loop;
  end loop;
  return true;
end;
$$;
revoke all on function public.alo_valid_dashboard_snapshot(jsonb) from public, anon, authenticated;
grant execute on function public.alo_valid_dashboard_snapshot(jsonb) to authenticated;

-- Add a bounded private dashboard arrangement snapshot; existing RLS and data remain unchanged.
-- Add validated replacement before dropping the old constraint; migration transaction prevents unguarded writes.
alter table public.alo_account_preferences add constraint alo_account_preferences_value_v5 check (coalesce(case key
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
    when 'mira-tempo' then jsonb_typeof(value) = 'string' and value #>> '{}' in ('calm','normal','brisk')
    when 'marketplace-interests' then case when jsonb_typeof(value) = 'array' then
      jsonb_array_length(value) <= 4
      and value <@ '["fitness","games","organize","connect"]'::jsonb
      and jsonb_array_length(value) =
        (value ? 'fitness')::int + (value ? 'games')::int + (value ? 'organize')::int + (value ? 'connect')::int
      else false end
    when 'life-look' then jsonb_typeof(value) = 'object'
      and value ?& array['frame','badge']
      and value - array['frame','badge'] = '{}'::jsonb
      and jsonb_typeof(value->'frame') = 'string'
      and jsonb_typeof(value->'badge') = 'string'
      and (value->>'frame' = '' or value->>'frame' in
        ('frame-all','frame-strength','frame-mind','frame-strategy','frame-social','frame-creative','frame-discipline'))
      and (value->>'badge' = '' or (value->>'badge') ~
        '^badge-(strength|mind|strategy|social|creative|discipline)-[123]$')
    when 'space-schedule' then case when jsonb_typeof(value) = 'object'
      and jsonb_typeof(value->'school') = 'number'
      and jsonb_typeof(value->'gym') = 'number'
      and jsonb_typeof(value->'gaming') = 'number'
      and jsonb_typeof(value->'night') = 'number' then
      value ?& array['chosen','auto','school','gym','gaming','night']
      and value - array['chosen','auto','school','gym','gaming','night'] = '{}'::jsonb
      and (value->'chosen' = 'null'::jsonb or
        (jsonb_typeof(value->'chosen') = 'string' and value->>'chosen' in ('school','gym','gaming','night')))
      and jsonb_typeof(value->'auto') = 'boolean'
      and (value->>'school')::numeric between 0 and 1439
      and (value->>'gym')::numeric between 0 and 1439
      and (value->>'gaming')::numeric between 0 and 1439
      and (value->>'night')::numeric between 0 and 1439
      and trunc((value->>'school')::numeric) = (value->>'school')::numeric
      and trunc((value->>'gym')::numeric) = (value->>'gym')::numeric
      and trunc((value->>'gaming')::numeric) = (value->>'gaming')::numeric
      and trunc((value->>'night')::numeric) = (value->>'night')::numeric
      else false end
    when 'dashboard-layout' then public.alo_valid_dashboard_snapshot(value)
    else false end, false));
alter table public.alo_account_preferences drop constraint alo_account_preferences_value;
alter table public.alo_account_preferences rename constraint alo_account_preferences_value_v5 to alo_account_preferences_value;
