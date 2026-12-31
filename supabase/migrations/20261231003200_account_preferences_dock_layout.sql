-- Bounded, pure validator for personal Dock identities; never reads any account data.
create function public.alo_valid_dock_snapshot(snapshot jsonb) returns boolean
language plpgsql immutable strict security invoker set search_path = '' as $$
declare
  folder_row jsonb;
  profile_row jsonb;
  profiles jsonb;
  pin_list jsonb;
  pin_row jsonb;
  app_row jsonb;
  app_id text;
  allowed_apps constant text[] := array[
    'mira','nexus','neonhain-city-drive','training','exercises','gta6','sport','dashboard',
    'marketplace','games','darts','tools','coach','browser','mira-devices','mira-agent','alo-code',
    'postfach','settings','health','programs','calisthenics','run','season','battle','battle-league',
    'leaderboard','clubs','alarm'
  ];
  allowed_pins text[] := allowed_apps;
  folder_ids text[] := array[]::text[];
  profile_ids text[] := array[]::text[];
  seen_apps text[];
  seen_pins text[];
  all_pin_lists jsonb;
begin
  if jsonb_typeof(snapshot) <> 'object' or octet_length(snapshot::text) > 30000
    or not (snapshot ?& array['pins','folders','profiles'])
    or snapshot - array['pins','folders','profiles'] <> '{}'::jsonb
    or jsonb_typeof(snapshot->'pins') is distinct from 'array'
    or jsonb_typeof(snapshot->'folders') is distinct from 'array'
    or jsonb_typeof(snapshot->'profiles') is distinct from 'object' then return false; end if;
  profiles := snapshot->'profiles';
  if not (profiles ?& array['separate','phone','wide','named'])
    or profiles - array['separate','phone','wide','named'] <> '{}'::jsonb
    or jsonb_typeof(profiles->'separate') is distinct from 'boolean'
    or jsonb_typeof(profiles->'named') is distinct from 'array'
    or jsonb_typeof(profiles->'phone') not in ('null','array')
    or jsonb_typeof(profiles->'wide') not in ('null','array') then return false; end if;
  if jsonb_array_length(snapshot->'folders') > 12 or jsonb_array_length(profiles->'named') > 6 then return false; end if;
  for folder_row in select value from jsonb_array_elements(snapshot->'folders') loop
    if jsonb_typeof(folder_row) is distinct from 'object'
      or not (folder_row ?& array['id','label','apps'])
      or folder_row - array['id','label','apps'] <> '{}'::jsonb
      or jsonb_typeof(folder_row->'id') is distinct from 'string'
      or (folder_row->>'id') !~ '^folder:[a-z0-9-]{1,60}$'
      or (folder_row->>'id') = any(folder_ids)
      or jsonb_typeof(folder_row->'label') is distinct from 'string'
      or char_length(folder_row->>'label') > 28
      or (folder_row->>'label') !~ '[^[:space:]]'
      or jsonb_typeof(folder_row->'apps') is distinct from 'array' then return false; end if;
    if jsonb_array_length(folder_row->'apps') < 1 or jsonb_array_length(folder_row->'apps') > cardinality(allowed_apps) then return false; end if;
    folder_ids := array_append(folder_ids,folder_row->>'id');
    allowed_pins := array_append(allowed_pins,folder_row->>'id');
    seen_apps := array[]::text[];
    for app_row in select value from jsonb_array_elements(folder_row->'apps') loop
      if jsonb_typeof(app_row) is distinct from 'string' then return false; end if;
      app_id := app_row #>> '{}';
      if not (app_id = any(allowed_apps)) or app_id = any(seen_apps) then return false; end if;
      seen_apps := array_append(seen_apps,app_id);
    end loop;
  end loop;
  all_pin_lists := jsonb_build_array(snapshot->'pins',profiles->'phone',profiles->'wide');
  for profile_row in select value from jsonb_array_elements(profiles->'named') loop
    if jsonb_typeof(profile_row) is distinct from 'object'
      or not (profile_row ?& array['id','name','pins'])
      or profile_row - array['id','name','pins'] <> '{}'::jsonb
      or jsonb_typeof(profile_row->'id') is distinct from 'string'
      or (profile_row->>'id') !~ '^p:[a-z0-9-]{1,78}$'
      or (profile_row->>'id') = any(profile_ids)
      or jsonb_typeof(profile_row->'name') is distinct from 'string'
      or char_length(profile_row->>'name') > 28
      or (profile_row->>'name') !~ '[^[:space:]]'
      or jsonb_typeof(profile_row->'pins') is distinct from 'array' then return false; end if;
    profile_ids := array_append(profile_ids,profile_row->>'id');
    all_pin_lists := all_pin_lists || jsonb_build_array(profile_row->'pins');
  end loop;
  for pin_list in select value from jsonb_array_elements(all_pin_lists) loop
    if pin_list = 'null'::jsonb then continue; end if;
    if jsonb_typeof(pin_list) <> 'array' then return false; end if;
    if jsonb_array_length(pin_list) > 4 then return false; end if;
    seen_pins := array[]::text[];
    for pin_row in select value from jsonb_array_elements(pin_list) loop
      if jsonb_typeof(pin_row) is distinct from 'string' then return false; end if;
      app_id := pin_row #>> '{}';
      if not (app_id = any(allowed_pins)) or app_id = any(seen_pins) then return false; end if;
      seen_pins := array_append(seen_pins,app_id);
    end loop;
  end loop;
  return true;
end;
$$;
revoke all on function public.alo_valid_dock_snapshot(jsonb) from public, anon, authenticated;
grant execute on function public.alo_valid_dock_snapshot(jsonb) to authenticated;

-- Add a bounded private Dock snapshot; existing RLS and data remain unchanged.
-- Add validated replacement before dropping the old constraint; migration transaction prevents unguarded writes.
alter table public.alo_account_preferences add constraint alo_account_preferences_value_v6 check (coalesce(case key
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
    when 'dock-layout' then public.alo_valid_dock_snapshot(value)
    else false end, false));
alter table public.alo_account_preferences drop constraint alo_account_preferences_value;
alter table public.alo_account_preferences rename constraint alo_account_preferences_value_v6 to alo_account_preferences_value;
