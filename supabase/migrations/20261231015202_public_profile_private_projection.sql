-- Keep explicitly enabled public profiles readable without expanding direct
-- profile-table access or exposing a SECURITY DEFINER function in the public API.
create schema alo_public_profile_private;
revoke all on schema alo_public_profile_private from public, anon, authenticated;
grant usage on schema alo_public_profile_private to anon, authenticated;

create function alo_public_profile_private.lookup_profile(_slug text)
returns table(
  display_name text, avatar_url text, level integer, xp integer,
  current_streak integer, longest_streak integer, best_count integer, battle_wins integer
)
language sql stable security definer set search_path = '' as $$
  with matches as (
    select p.display_name, p.avatar_url, p.level, p.xp, p.current_streak,
           p.longest_streak, p.best_count, p.battle_wins
    from public.profiles p
    where p.public_enabled = true
      and pg_catalog.length(pg_catalog.btrim(_slug)) between 1 and 60
      and pg_catalog.lower(p.public_slug) = pg_catalog.lower(pg_catalog.btrim(_slug))
    limit 2
  )
  select m.display_name, m.avatar_url, m.level, m.xp, m.current_streak,
         m.longest_streak, m.best_count, m.battle_wins
  from matches m where (select count(*) from matches) = 1;
$$;
revoke all on function alo_public_profile_private.lookup_profile(text) from public, anon, authenticated;
grant execute on function alo_public_profile_private.lookup_profile(text) to anon, authenticated;

-- Preserve the existing slug-based RPC ABI and grants for both old and new clients.
create or replace function public.public_profile(_slug text)
returns table(
  display_name text, avatar_url text, level integer, xp integer,
  current_streak integer, longest_streak integer, best_count integer, battle_wins integer
)
language sql stable security invoker set search_path = '' as $$
  select * from alo_public_profile_private.lookup_profile(_slug);
$$;
revoke all on function public.public_profile(text) from public, anon, authenticated;
grant execute on function public.public_profile(text) to anon, authenticated;
