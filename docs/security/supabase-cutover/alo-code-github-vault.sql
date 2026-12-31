-- Separate, deliberately staged migration for the independent Alo database.
-- Requires the existing Vault and active-session boundary. No provider or user data is modified.
create table alo_mira_keyring.code_github_connections (
  account_id uuid primary key references auth.users(id) on delete cascade,
  repository text not null check (repository ~ '^[a-z0-9][a-z0-9-]{0,38}/[a-z0-9_.-]{1,100}$' and repository !~ '/\.{1,2}$'),
  connection_id uuid not null unique default pg_catalog.gen_random_uuid(),
  secret_id uuid not null unique,
  updated_at timestamptz not null default pg_catalog.now()
);
alter table alo_mira_keyring.code_github_connections enable row level security;
revoke all on table alo_mira_keyring.code_github_connections from public, anon, authenticated, service_role;
create trigger erase_code_github_secret after delete on alo_mira_keyring.code_github_connections
  for each row execute function alo_mira_keyring.erase_secret();

create function public.alo_code_github_status(p_account uuid, p_session uuid)
returns table(repository text, connection_id uuid, updated_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not alo_mira_keyring.active_session(p_account,p_session) then
    raise exception 'Active Alo session required' using errcode='42501';
  end if;
  return query select c.repository, c.connection_id, c.updated_at
    from alo_mira_keyring.code_github_connections c where c.account_id=p_account;
end;
$$;

create function public.alo_code_github_save(p_account uuid, p_session uuid, p_repository text,
  p_value text, p_expected_connection uuid)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  previous uuid;
  secret uuid;
  next_connection uuid := pg_catalog.gen_random_uuid();
begin
  if not alo_mira_keyring.active_session(p_account,p_session)
    or p_repository is null or p_repository !~ '^[a-z0-9][a-z0-9-]{0,38}/[a-z0-9_.-]{1,100}$'
    or p_repository ~ '/\.{1,2}$' or p_value is null
    or p_value !~ '^github_pat_[A-Za-z0-9_]{20,250}$' then
    raise exception 'Invalid GitHub connection';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('alo-code-github:' || p_account::text,0));
  select c.connection_id,c.secret_id into previous,secret
    from alo_mira_keyring.code_github_connections c where c.account_id=p_account;
  if previous is distinct from p_expected_connection then
    raise exception 'GitHub connection changed';
  end if;
  if secret is null then
    secret := vault.create_secret(p_value);
    insert into alo_mira_keyring.code_github_connections(account_id,repository,connection_id,secret_id)
      values(p_account,p_repository,next_connection,secret);
  else
    perform vault.update_secret(secret,p_value);
    update alo_mira_keyring.code_github_connections set repository=p_repository,
      connection_id=next_connection,updated_at=pg_catalog.now() where account_id=p_account;
  end if;
  return next_connection;
end;
$$;

create function public.alo_code_github_use(p_account uuid,p_session uuid,p_repository text,p_connection uuid)
returns text language sql stable security definer set search_path = '' as $$
  select v.decrypted_secret from alo_mira_keyring.code_github_connections c
    join vault.decrypted_secrets v on v.id=c.secret_id
  where c.account_id=p_account and c.repository=p_repository and c.connection_id=p_connection
    and alo_mira_keyring.active_session(p_account,p_session);
$$;

create function public.alo_code_github_delete(p_account uuid,p_session uuid,p_connection uuid)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  if not alo_mira_keyring.active_session(p_account,p_session) then
    raise exception 'Active Alo session required' using errcode='42501';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('alo-code-github:' || p_account::text,0));
  delete from alo_mira_keyring.code_github_connections
    where account_id=p_account and connection_id=p_connection;
  return found;
end;
$$;

revoke all on function public.alo_code_github_status(uuid,uuid),
  public.alo_code_github_save(uuid,uuid,text,text,uuid),
  public.alo_code_github_use(uuid,uuid,text,uuid),
  public.alo_code_github_delete(uuid,uuid,uuid)
from public, anon, authenticated;
grant execute on function public.alo_code_github_status(uuid,uuid),
  public.alo_code_github_save(uuid,uuid,text,text,uuid),
  public.alo_code_github_use(uuid,uuid,text,uuid),
  public.alo_code_github_delete(uuid,uuid,uuid)
to service_role;
