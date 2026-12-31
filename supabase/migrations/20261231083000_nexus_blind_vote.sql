-- Private group polls. Individual votes never appear in the client API.
create schema alo_nexus_vote_private;
revoke all on schema alo_nexus_vote_private from public,anon,authenticated,service_role;
grant usage on schema alo_nexus_vote_private to authenticated;

create table alo_nexus_vote_private.polls (
  id uuid primary key,
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  creator_id uuid not null references auth.users(id) on delete cascade,
  question text not null check (char_length(btrim(question)) between 1 and 160 and char_length(question)<=160),
  created_at timestamptz not null default now(),
  closes_at timestamptz,
  yes_count integer,
  no_count integer,
  check ((yes_count is null and no_count is null) or
    (closes_at is not null and yes_count is not null and no_count is not null and yes_count>=0 and no_count>=0 and yes_count+no_count>=3))
);
create table alo_nexus_vote_private.eligible (
  poll_id uuid not null references alo_nexus_vote_private.polls(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  primary key(poll_id,user_id)
);
create table alo_nexus_vote_private.ballots (
  poll_id uuid not null,
  user_id uuid not null,
  choice boolean not null,
  primary key(poll_id,user_id),
  foreign key(poll_id,user_id) references alo_nexus_vote_private.eligible(poll_id,user_id) on delete cascade
);
alter table alo_nexus_vote_private.polls enable row level security;
alter table alo_nexus_vote_private.eligible enable row level security;
alter table alo_nexus_vote_private.ballots enable row level security;
revoke all on all tables in schema alo_nexus_vote_private from public,anon,authenticated,service_role;
create index nexus_vote_conversation on alo_nexus_vote_private.polls(conversation_id,created_at desc);
create index nexus_vote_creator on alo_nexus_vote_private.polls(creator_id,created_at desc);
create index nexus_vote_eligible_user on alo_nexus_vote_private.eligible(user_id);

create function alo_nexus_vote_private.actor(p_expected_user uuid,p_conversation uuid)
returns uuid language plpgsql stable security definer set search_path='' as $$
declare me uuid := auth.uid();
begin
  if me is null or me is distinct from p_expected_user or not coalesce(public.is_registered_user(),false)
    or not exists(select 1 from public.conversations c where c.id=p_conversation and c.kind='group')
    or not exists(select 1 from public.conversation_members m where m.conversation_id=p_conversation and m.user_id=me)
    or not coalesce(public.can_post_in_conversation(p_conversation),false) then
    raise exception 'not_allowed' using errcode='42501';
  end if;
  return me;
end;
$$;
revoke all on function alo_nexus_vote_private.actor(uuid,uuid) from public,anon,authenticated,service_role;

create function alo_nexus_vote_private.create_poll(p_expected_user uuid,p_conversation uuid,p_id uuid,p_question text)
returns boolean language plpgsql security definer set search_path='' as $$
declare me uuid := alo_nexus_vote_private.actor(p_expected_user,p_conversation); inserted boolean;
begin
  if p_id is null or p_question is null or char_length(btrim(p_question)) not between 1 and 160
    or char_length(p_question)>160 then raise exception 'invalid_question' using errcode='22023'; end if;
  perform pg_advisory_xact_lock(hashtextextended(me::text,0));
  if exists(select 1 from alo_nexus_vote_private.polls p where p.id=p_id and p.creator_id=me) then
    return exists(select 1 from alo_nexus_vote_private.polls p where p.id=p_id and p.creator_id=me
      and p.conversation_id=p_conversation and p.question=btrim(p_question));
  end if;
  if (select count(*) from public.conversation_members m where m.conversation_id=p_conversation)<3 then
    raise exception 'needs_three_group_members' using errcode='22023';
  end if;
  if (select count(*) from alo_nexus_vote_private.polls p where p.creator_id=me and p.created_at>now()-interval '1 day')>=10 then
    raise exception 'daily_poll_limit' using errcode='22023';
  end if;
  insert into alo_nexus_vote_private.polls(id,conversation_id,creator_id,question)
    values(p_id,p_conversation,me,btrim(p_question)) on conflict(id) do nothing returning true into inserted;
  if not coalesce(inserted,false) then return false; end if;
  insert into alo_nexus_vote_private.eligible(poll_id,user_id)
    select p_id,m.user_id from public.conversation_members m where m.conversation_id=p_conversation;
  if (select count(*) from alo_nexus_vote_private.eligible e where e.poll_id=p_id)<3 then
    raise exception 'needs_three_group_members' using errcode='22023';
  end if;
  return true;
end;
$$;
revoke all on function alo_nexus_vote_private.create_poll(uuid,uuid,uuid,text) from public,anon,authenticated,service_role;
grant execute on function alo_nexus_vote_private.create_poll(uuid,uuid,uuid,text) to authenticated;

create function alo_nexus_vote_private.cast_vote(p_expected_user uuid,p_conversation uuid,p_id uuid,p_choice boolean)
returns boolean language plpgsql security definer set search_path='' as $$
declare me uuid := alo_nexus_vote_private.actor(p_expected_user,p_conversation);
  poll alo_nexus_vote_private.polls%rowtype;
begin
  if p_choice is null then return false; end if;
  select * into poll from alo_nexus_vote_private.polls p
    where p.id=p_id and p.conversation_id=p_conversation for update;
  if not found or poll.closes_at is not null or poll.created_at<now()-interval '7 days'
    or not exists(select 1 from alo_nexus_vote_private.eligible e where e.poll_id=p_id and e.user_id=me) then return false; end if;
  -- One account, one ballot. A network retry cannot produce a second vote or change a prior choice.
  insert into alo_nexus_vote_private.ballots(poll_id,user_id,choice) values(p_id,me,p_choice) on conflict do nothing;
  return exists(select 1 from alo_nexus_vote_private.ballots b where b.poll_id=p_id and b.user_id=me and b.choice=p_choice);
end;
$$;
revoke all on function alo_nexus_vote_private.cast_vote(uuid,uuid,uuid,boolean) from public,anon,authenticated,service_role;
grant execute on function alo_nexus_vote_private.cast_vote(uuid,uuid,uuid,boolean) to authenticated;

create function alo_nexus_vote_private.close_poll(p_expected_user uuid,p_conversation uuid,p_id uuid)
returns boolean language plpgsql security definer set search_path='' as $$
declare me uuid := alo_nexus_vote_private.actor(p_expected_user,p_conversation);
  poll alo_nexus_vote_private.polls%rowtype; y integer; n integer;
begin
  select * into poll from alo_nexus_vote_private.polls p
    where p.id=p_id and p.conversation_id=p_conversation and p.creator_id=me for update;
  if not found then return false; end if;
  if poll.closes_at is not null then return true; end if;
  select count(*) filter(where b.choice),count(*) filter(where not b.choice) into y,n
    from alo_nexus_vote_private.ballots b where b.poll_id=p_id
    and exists(select 1 from public.conversation_members m where m.conversation_id=p_conversation and m.user_id=b.user_id);
  -- Freeze a single aggregate; do not allow comparisons of changing individual choices.
  update alo_nexus_vote_private.polls set closes_at=now(),
    yes_count=case when y+n>=3 then y else null end,
    no_count=case when y+n>=3 then n else null end where id=p_id;
  delete from alo_nexus_vote_private.ballots where poll_id=p_id;
  return true;
end;
$$;
revoke all on function alo_nexus_vote_private.close_poll(uuid,uuid,uuid) from public,anon,authenticated,service_role;
grant execute on function alo_nexus_vote_private.close_poll(uuid,uuid,uuid) to authenticated;

create function alo_nexus_vote_private.list_polls(p_expected_user uuid,p_conversation uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare me uuid := alo_nexus_vote_private.actor(p_expected_user,p_conversation);
begin
  return coalesce((select jsonb_agg(q.item order by q.created_at desc,q.id) from (
    select p.id,p.created_at,jsonb_build_object('id',p.id,'question',p.question,'mine',p.creator_id=me,
      'closed',p.closes_at is not null,'expired',p.created_at<now()-interval '7 days',
      'voted',p.closes_at is null and exists(select 1 from alo_nexus_vote_private.ballots b where b.poll_id=p.id and b.user_id=me),
      'yes',p.yes_count,'no',p.no_count) as item
    from alo_nexus_vote_private.polls p where p.conversation_id=p_conversation
      and exists(select 1 from alo_nexus_vote_private.eligible e where e.poll_id=p.id and e.user_id=me)
    order by p.created_at desc,p.id limit 50
  ) q),'[]'::jsonb);
end;
$$;
revoke all on function alo_nexus_vote_private.list_polls(uuid,uuid) from public,anon,authenticated,service_role;
grant execute on function alo_nexus_vote_private.list_polls(uuid,uuid) to authenticated;

create function public.alo_nexus_blind_vote_create(p_expected_user uuid,p_conversation uuid,p_id uuid,p_question text)
returns boolean language sql security invoker set search_path='' as $$
  select alo_nexus_vote_private.create_poll(p_expected_user,p_conversation,p_id,p_question);
$$;
create function public.alo_nexus_blind_vote_cast(p_expected_user uuid,p_conversation uuid,p_id uuid,p_choice boolean)
returns boolean language sql security invoker set search_path='' as $$
  select alo_nexus_vote_private.cast_vote(p_expected_user,p_conversation,p_id,p_choice);
$$;
create function public.alo_nexus_blind_vote_close(p_expected_user uuid,p_conversation uuid,p_id uuid)
returns boolean language sql security invoker set search_path='' as $$
  select alo_nexus_vote_private.close_poll(p_expected_user,p_conversation,p_id);
$$;
create function public.alo_nexus_blind_vote_list(p_expected_user uuid,p_conversation uuid)
returns jsonb language sql stable security invoker set search_path='' as $$
  select alo_nexus_vote_private.list_polls(p_expected_user,p_conversation);
$$;
revoke all on function public.alo_nexus_blind_vote_create(uuid,uuid,uuid,text),public.alo_nexus_blind_vote_cast(uuid,uuid,uuid,boolean),
  public.alo_nexus_blind_vote_close(uuid,uuid,uuid),public.alo_nexus_blind_vote_list(uuid,uuid) from public,anon,authenticated,service_role;
grant execute on function public.alo_nexus_blind_vote_create(uuid,uuid,uuid,text),public.alo_nexus_blind_vote_cast(uuid,uuid,uuid,boolean),
  public.alo_nexus_blind_vote_close(uuid,uuid,uuid),public.alo_nexus_blind_vote_list(uuid,uuid) to authenticated;
