-- Inactive follow-up: install after account-keyring.sql on the new locked target.
-- A JWT can remain cryptographically valid after revocation. Check its active auth session
-- on every stored-key request, in the same transaction that reads or changes the secret.
create function alo_mira_keyring.active_session(p_account uuid, p_session uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from auth.sessions s join auth.users u on u.id=s.user_id
    where s.id=p_session and s.user_id=p_account and not u.is_anonymous
      and (s.not_after is null or s.not_after>pg_catalog.now())
  )
$$;
revoke all on function alo_mira_keyring.active_session(uuid, uuid) from public, anon, authenticated, service_role;

create function public.mira_account_key_status(p_account uuid, p_session uuid)
returns table (provider text, updated_at timestamptz, enabled boolean)
language sql stable security definer set search_path = '' as $$
  select k.provider, k.updated_at, k.enabled
  from alo_mira_keyring.account_keys k
  where k.account_id = p_account
    and alo_mira_keyring.active_session(p_account, p_session)
  order by k.provider;
$$;

create function public.mira_account_key_save(p_account uuid, p_session uuid, p_provider text, p_value text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  stored uuid;
begin
  if p_account is null or p_provider is null
    or p_provider not in ('google', 'openrouter') or p_value is null
    or pg_catalog.length(p_value) not between 1 and 500
    or p_value ~ '[[:cntrl:]]'
    or not alo_mira_keyring.active_session(p_account, p_session) then
    raise exception 'Invalid provider credential';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended('alo-mira:' || p_account::text || ':' || p_provider, 0)
  );
  select k.secret_id into stored
  from alo_mira_keyring.account_keys k
  where k.account_id = p_account and k.provider = p_provider;
  if stored is null then
    stored := vault.create_secret(p_value);
    insert into alo_mira_keyring.account_keys (account_id, provider, secret_id)
    values (p_account, p_provider, stored);
  else
    perform vault.update_secret(stored, p_value);
    update alo_mira_keyring.account_keys
    set updated_at = pg_catalog.now(), enabled = false
    where account_id = p_account and provider = p_provider;
  end if;
end;
$$;

create function public.mira_account_key_use(p_account uuid, p_session uuid, p_provider text)
returns text language sql stable security definer set search_path = '' as $$
  select v.decrypted_secret
  from alo_mira_keyring.account_keys k
  join vault.decrypted_secrets v on v.id = k.secret_id
  where k.account_id = p_account and k.provider = p_provider and k.enabled
    and alo_mira_keyring.active_session(p_account, p_session);
$$;

create function public.mira_account_key_delete(p_account uuid, p_session uuid, p_provider text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not alo_mira_keyring.active_session(p_account, p_session) then
    raise exception 'Active Alo session required' using errcode = '42501';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended('alo-mira:' || p_account::text || ':' || p_provider, 0)
  );
  delete from alo_mira_keyring.account_keys
  where account_id = p_account and provider = p_provider;
end;
$$;

create function public.mira_account_key_set_enabled(p_account uuid, p_session uuid, p_provider text, p_enabled boolean)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  if p_enabled is null or not alo_mira_keyring.active_session(p_account, p_session) then
    raise exception 'Invalid account key preference';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended('alo-mira:' || p_account::text || ':' || p_provider, 0)
  );
  update alo_mira_keyring.account_keys set enabled=p_enabled
    where account_id=p_account and provider=p_provider;
  return found;
end;
$$;
revoke all on function public.mira_account_key_set_enabled(uuid, uuid, text, boolean) from public, anon, authenticated;
grant execute on function public.mira_account_key_set_enabled(uuid, uuid, text, boolean) to service_role;
revoke all on function public.mira_account_key_status(uuid, uuid) from public, anon, authenticated;
revoke all on function public.mira_account_key_save(uuid, uuid, text, text) from public, anon, authenticated;
revoke all on function public.mira_account_key_use(uuid, uuid, text) from public, anon, authenticated;
revoke all on function public.mira_account_key_delete(uuid, uuid, text) from public, anon, authenticated;
grant execute on function public.mira_account_key_status(uuid, uuid) to service_role;
grant execute on function public.mira_account_key_save(uuid, uuid, text, text) to service_role;
grant execute on function public.mira_account_key_use(uuid, uuid, text) to service_role;
grant execute on function public.mira_account_key_delete(uuid, uuid, text) to service_role;

-- Prevent the pre-session overloads from being called by the server.
revoke all on function public.mira_account_key_status(uuid),
  public.mira_account_key_save(uuid, text, text),
  public.mira_account_key_use(uuid, text),
  public.mira_account_key_delete(uuid, text),
  public.mira_account_key_set_enabled(uuid, text, boolean)
from public, anon, authenticated, service_role;
