-- Profile-wide UPDATE stays disabled. Only the owner may set their share
-- address and opt-in flag; revocation never depends on a valid address.
create function alo_public_profile_private.save_visibility(
  p_expected_user uuid,p_slug text,p_enabled boolean
) returns table(public_slug text,public_enabled boolean)
language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid();
begin
  if me is null or p_expected_user is distinct from me
    or auth.jwt()->>'is_anonymous' = 'true' then
    raise exception 'Registered account required' using errcode='42501';
  end if;
  if p_enabled is null or (p_enabled and p_slug is null) then
    raise exception 'Invalid profile visibility' using errcode='22023';
  end if;
  if p_slug is null then
    -- A private profile can always be made/stayed private, even with an old or broken slug.
    return query update public.profiles p set public_enabled=false
      where p.id=me returning p.public_slug,p.public_enabled;
  else
    if p_slug !~ '^[a-z0-9-]{3,40}$' then
      raise exception 'Invalid profile address' using errcode='22023';
    end if;
    perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('alo-public-profile:' || p_slug,0));
    if exists(select 1 from public.profiles p where p.id<>me
      and pg_catalog.lower(pg_catalog.btrim(p.public_slug))=p_slug) then
      raise exception 'Profile address already exists' using errcode='23505';
    end if;
    return query update public.profiles p
      set public_slug=p_slug,public_enabled=p_enabled
      where p.id=me returning p.public_slug,p.public_enabled;
  end if;
  if not found then raise exception 'Profile unavailable' using errcode='22023'; end if;
end;
$$;
revoke all on function alo_public_profile_private.save_visibility(uuid,text,boolean) from public, anon, authenticated;
grant execute on function alo_public_profile_private.save_visibility(uuid,text,boolean) to authenticated;

create function public.alo_save_public_profile_visibility(
  p_expected_user uuid,p_slug text,p_enabled boolean
) returns table(public_slug text,public_enabled boolean)
language sql security invoker set search_path = '' as $$
  select * from alo_public_profile_private.save_visibility(p_expected_user,p_slug,p_enabled);
$$;
revoke all on function public.alo_save_public_profile_visibility(uuid,text,boolean) from public, anon, authenticated;
grant execute on function public.alo_save_public_profile_visibility(uuid,text,boolean) to authenticated;
