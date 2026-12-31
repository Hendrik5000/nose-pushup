-- Allow only the validated GitHub owner/repository preference, never a URL, token or setup object.
-- Add validated replacement before dropping the old constraint; migration transaction prevents unguarded writes.
alter table public.alo_account_preferences add constraint alo_account_preferences_value_v11 check (coalesce(case key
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
    when 'game-favorites' then case when jsonb_typeof(value) = 'array' then
      jsonb_array_length(value) <= 5
      and value <@ '["grid-defense","kupferkern","neon-starfighter","chess","neonhain-city-drive"]'::jsonb
      and jsonb_array_length(value) =
        (value ? 'grid-defense')::int + (value ? 'kupferkern')::int +
        (value ? 'neon-starfighter')::int + (value ? 'chess')::int +
        (value ? 'neonhain-city-drive')::int
      else false end
    when 'weight-unit' then jsonb_typeof(value) = 'string' and value #>> '{}' in ('kg','lb')
    when 'alo-code-repository' then jsonb_typeof(value) = 'string' and
      (value #>> '{}' = '' or (value #>> '{}' ~ '^[A-Za-z0-9][A-Za-z0-9-]{0,38}/[A-Za-z0-9_.-]{1,100}$'
      and value #>> '{}' !~ '/[.]{1,2}$'))
    when 'theme-favorites' then case when jsonb_typeof(value) = 'array' then
      jsonb_array_length(value) <= 14
      and value <@ '["solar","ember","aqua","neon","violet","mono","daylight","sand","forest","midnight","rose","contrast","glacier","glass"]'::jsonb
      and jsonb_array_length(value) =
        (value ? 'solar')::int +
        (value ? 'ember')::int +
        (value ? 'aqua')::int +
        (value ? 'neon')::int +
        (value ? 'violet')::int +
        (value ? 'mono')::int +
        (value ? 'daylight')::int +
        (value ? 'sand')::int +
        (value ? 'forest')::int +
        (value ? 'midnight')::int +
        (value ? 'rose')::int +
        (value ? 'contrast')::int +
        (value ? 'glacier')::int +
        (value ? 'glass')::int
      else false end
    else case when key in (
      'game-controls:grid-defense','game-controls:kupferkern','game-controls:neon-starfighter',
      'game-controls:chess','game-controls:neonhain-city-drive','game-controls:darts') then
        jsonb_typeof(value) = 'object'
        and value ?& array['showHints','reduceMenuMotion']
        and value - array['showHints','reduceMenuMotion'] = '{}'::jsonb
        and jsonb_typeof(value->'showHints') = 'boolean'
        and jsonb_typeof(value->'reduceMenuMotion') = 'boolean'
      else false end
    end, false));
alter table public.alo_account_preferences drop constraint alo_account_preferences_value;
alter table public.alo_account_preferences rename constraint alo_account_preferences_value_v11 to alo_account_preferences_value;
