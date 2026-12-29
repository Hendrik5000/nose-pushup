-- Inactive cutover migration for the verified new Alo Supabase, feature flag remains disabled.
-- The user-facing API returns status only. Plaintext may be requested exclusively by
-- trusted service-role code after authenticating the user who will use the key.
create extension if not exists supabase_vault with schema vault;
create schema alo_mira_keyring;
revoke all on schema alo_mira_keyring from public, anon, authenticated, service_role;

create table alo_mira_keyring.account_keys (
  account_id uuid not null references auth.users (id) on delete cascade,
  provider text not null check (provider in ('google', 'openrouter')),
  secret_id uuid not null unique,
  enabled boolean not null default false,
  updated_at timestamptz not null default pg_catalog.now(),
  primary key (account_id, provider)
);
alter table alo_mira_keyring.account_keys enable row level security;
revoke all on table alo_mira_keyring.account_keys from public, anon, authenticated, service_role;

create function alo_mira_keyring.erase_secret()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  delete from vault.secrets where id = old.secret_id;
  return old;
end;
$$;
revoke all on function alo_mira_keyring.erase_secret() from public, anon, authenticated, service_role;
create trigger erase_account_key
after delete on alo_mira_keyring.account_keys
for each row execute function alo_mira_keyring.erase_secret();

create function public.mira_account_key_status(p_account uuid)
returns table (provider text, updated_at timestamptz, enabled boolean)
language sql stable security definer set search_path = '' as $$
  select k.provider, k.updated_at, k.enabled
  from alo_mira_keyring.account_keys k
  where k.account_id = p_account
    and exists (select 1 from auth.users u where u.id=p_account and not u.is_anonymous)
  order by k.provider;
$$;

create function public.mira_account_key_save(p_account uuid, p_provider text, p_value text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  stored uuid;
begin
  if p_account is null or p_provider is null
    or p_provider not in ('google', 'openrouter') or p_value is null
    or pg_catalog.length(p_value) not between 1 and 500
    or p_value ~ '[[:cntrl:]]'
    or not exists (select 1 from auth.users u where u.id=p_account and not u.is_anonymous) then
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

create function public.mira_account_key_use(p_account uuid, p_provider text)
returns text language sql stable security definer set search_path = '' as $$
  select v.decrypted_secret
  from alo_mira_keyring.account_keys k
  join vault.decrypted_secrets v on v.id = k.secret_id
  where k.account_id = p_account and k.provider = p_provider and k.enabled
    and exists (select 1 from auth.users u where u.id=p_account and not u.is_anonymous);
$$;

create function public.mira_account_key_delete(p_account uuid, p_provider text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended('alo-mira:' || p_account::text || ':' || p_provider, 0)
  );
  delete from alo_mira_keyring.account_keys
  where account_id = p_account and provider = p_provider;
end;
$$;

create function public.mira_account_key_set_enabled(p_account uuid, p_provider text, p_enabled boolean)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  if p_enabled is null or not exists (select 1 from auth.users u where u.id=p_account and not u.is_anonymous) then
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
revoke all on function public.mira_account_key_set_enabled(uuid, text, boolean) from public, anon, authenticated;
grant execute on function public.mira_account_key_set_enabled(uuid, text, boolean) to service_role;
revoke all on function public.mira_account_key_status(uuid) from public, anon, authenticated;
revoke all on function public.mira_account_key_save(uuid, text, text) from public, anon, authenticated;
revoke all on function public.mira_account_key_use(uuid, text) from public, anon, authenticated;
revoke all on function public.mira_account_key_delete(uuid, text) from public, anon, authenticated;
grant execute on function public.mira_account_key_status(uuid) to service_role;
grant execute on function public.mira_account_key_save(uuid, text, text) to service_role;
grant execute on function public.mira_account_key_use(uuid, text) to service_role;
grant execute on function public.mira_account_key_delete(uuid, text) to service_role;
