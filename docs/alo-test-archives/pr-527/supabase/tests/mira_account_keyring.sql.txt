-- Isolated disposable test database only, after applying the keyring migration.
-- Test keys are inert strings; all fixture rows and secrets roll back.
begin;

do $$
declare
  account_a uuid := '160070f0-bfb3-47b6-9a15-4d8a85e03fa5';
  account_b uuid := 'c376e58e-d48a-43cf-b28e-2c358d604eef';
  secret_id_to_delete uuid;
begin
  if has_function_privilege('authenticated', 'public.mira_account_key_use(uuid,text)', 'execute')
    or has_function_privilege('anon', 'public.mira_account_key_use(uuid,text)', 'execute') then
    raise exception 'Browser roles must not read plaintext';
  end if;
  insert into auth.users (id) values (account_a), (account_b);
  perform public.mira_account_key_save(account_a, 'google', 'fixture-own-key');
  perform public.mira_account_key_save(account_b, 'google', 'fixture-independent-key');
  if public.mira_account_key_use(account_a, 'google') is distinct from 'fixture-own-key'
    or public.mira_account_key_use(account_b, 'google') is distinct from 'fixture-independent-key'
    or public.mira_account_key_use(account_a, 'openrouter') is not null then
    raise exception 'Accounts or providers are not isolated';
  end if;

  perform public.mira_account_key_save(account_a, 'google', 'fixture-replaced-key');
  if public.mira_account_key_use(account_a, 'google') is distinct from 'fixture-replaced-key' then
    raise exception 'Credential replacement did not succeed';
  end if;
  perform public.mira_account_key_delete(account_a, 'google');
  if public.mira_account_key_use(account_a, 'google') is not null
    or public.mira_account_key_use(account_b, 'google') is distinct from 'fixture-independent-key' then
    raise exception 'Credential deletion affected the wrong account';
  end if;

  select secret_id into secret_id_to_delete
  from alo_mira_keyring.account_keys where account_id = account_b and provider = 'google';
  delete from auth.users where id = account_b;
  if exists (select 1 from vault.secrets where id = secret_id_to_delete) then
    raise exception 'Account deletion did not erase the stored credential';
  end if;
end;
$$;

rollback;
