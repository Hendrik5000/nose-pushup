-- STAGED ADDITIVE CANDIDATE. Requires installed account-keyring-session.sql on the
-- independent Alo project. No existing records, API keys, generation routes or grants modified.
-- Before application: review exact schema, account/session boundaries, rollback and synthetic tests.
begin;

-- Separate affirmative provider opt-in. No write RPC until the future consent /
-- private paid-key management flow is reviewed. Empty at installation.
create table alo_mira_keyring.paid_provider_opt_ins (
  account_id uuid references auth.users(id) on delete cascade,
  provider text check (provider in ('anthropic', 'openai')),
  opted_in boolean not null default false,
  primary key (account_id, provider)
);
alter table alo_mira_keyring.paid_provider_opt_ins enable row level security;
revoke all on table alo_mira_keyring.paid_provider_opt_ins from public, anon, authenticated, service_role;

create table alo_mira_keyring.paid_quotes (
  quote_id uuid primary key default pg_catalog.gen_random_uuid(),
  account_id uuid not null references auth.users(id) on delete cascade,
  session_id uuid not null references auth.sessions(id) on delete cascade,
  provider text not null check (provider in ('anthropic', 'openai')),
  model text not null check (model ~ '^[A-Za-z0-9._-]{1,120}$'),
  envelope_digest text not null check (envelope_digest ~ '^[0-9a-f]{64}$'),
  tariff_revision text not null check (tariff_revision ~ '^[A-Za-z0-9._-]{1,120}$'),
  maximum_usd_micros integer not null check (maximum_usd_micros between 1 and 2000000),
  max_output_tokens integer not null check (max_output_tokens between 1 and 1024),
  issued_at timestamptz not null default pg_catalog.clock_timestamp(),
  expires_at timestamptz not null,
  consumed_at timestamptz,
  check (expires_at > issued_at and expires_at <= issued_at + interval '2 minutes'),
  check (consumed_at is null or (consumed_at >= issued_at and consumed_at < expires_at))
);
alter table alo_mira_keyring.paid_quotes enable row level security;
revoke all on table alo_mira_keyring.paid_quotes from public, anon, authenticated, service_role;
create index paid_quotes_account_expiry_idx on alo_mira_keyring.paid_quotes(account_id, expires_at);

create function public.mira_paid_quote_issue(
  p_account uuid, p_session uuid, p_provider text, p_model text, p_envelope text,
  p_tariff_revision text, p_maximum_micros integer, p_output_tokens integer
) returns table (quote_id uuid, expires_at timestamptz)
language plpgsql security definer set search_path = '' as $$
declare issued timestamptz;
begin
  if alo_mira_keyring.active_session(p_account,p_session) is distinct from true then
    raise exception 'Active Alo session required' using errcode = '42501';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended('alo-paid-quote:' || p_account::text,0)
  );
  issued := pg_catalog.clock_timestamp();
  if not exists (
    select 1 from auth.sessions s join auth.users u on u.id=s.user_id
      where s.id=p_session and s.user_id=p_account and not u.is_anonymous
        and (s.not_after is null or s.not_after>issued)
  ) or not exists (
    select 1 from alo_mira_keyring.paid_provider_opt_ins o
      where o.account_id=p_account and o.provider=p_provider and o.opted_in
  ) then raise exception 'Active paid opt-in required' using errcode='42501'; end if;
  delete from alo_mira_keyring.paid_quotes q where q.account_id=p_account
    and q.expires_at <= issued;
  -- Bound the pending/consumed proof rows per account; consumption cannot create rows.
  if (select count(*) from alo_mira_keyring.paid_quotes q where q.account_id=p_account) >= 10 then
    raise exception 'Too many outstanding quotes';
  end if;
  return query insert into alo_mira_keyring.paid_quotes
    (account_id,session_id,provider,model,envelope_digest,tariff_revision,
      maximum_usd_micros,max_output_tokens,issued_at,expires_at)
  values (p_account,p_session,p_provider,p_model,p_envelope,p_tariff_revision,
    p_maximum_micros,p_output_tokens,issued,issued+interval '2 minutes')
  returning paid_quotes.quote_id, paid_quotes.expires_at;
end;
$$;

create function public.mira_paid_quote_consume(
  p_quote_id uuid, p_account uuid, p_session uuid, p_provider text, p_model text,
  p_envelope text, p_tariff_revision text, p_maximum_micros integer, p_output_tokens integer
) returns boolean language plpgsql security definer set search_path = '' as $$
declare claimed timestamptz;
begin
  -- Same-account issue and consume operations serialize; use a timestamp captured AFTER
  -- waiting for the lock so an expired quote cannot be approved by a delayed request.
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended('alo-paid-quote:' || p_account::text,0)
  );
  claimed := pg_catalog.clock_timestamp();
  update alo_mira_keyring.paid_quotes q set consumed_at=claimed
    where q.quote_id=p_quote_id and q.account_id=p_account and q.session_id=p_session
      and q.provider=p_provider and q.model=p_model and q.envelope_digest=p_envelope
      and q.tariff_revision=p_tariff_revision and q.maximum_usd_micros=p_maximum_micros
      and q.max_output_tokens=p_output_tokens and q.expires_at>claimed
      and q.consumed_at is null and alo_mira_keyring.active_session(p_account,p_session)
      and exists (select 1 from auth.sessions s join auth.users u on u.id=s.user_id
        where s.id=p_session and s.user_id=p_account and not u.is_anonymous
          and (s.not_after is null or s.not_after>claimed))
      and exists (select 1 from alo_mira_keyring.paid_provider_opt_ins o
        where o.account_id=p_account and o.provider=p_provider and o.opted_in);
  return found;
end;
$$;
revoke all on function public.mira_paid_quote_issue(uuid,uuid,text,text,text,text,integer,integer)
  from public, anon, authenticated;
revoke all on function public.mira_paid_quote_consume(uuid,uuid,uuid,text,text,text,text,integer,integer)
  from public, anon, authenticated;
grant execute on function public.mira_paid_quote_issue(uuid,uuid,text,text,text,text,integer,integer)
  to service_role;
grant execute on function public.mira_paid_quote_consume(uuid,uuid,uuid,text,text,text,text,integer,integer)
  to service_role;

commit;
