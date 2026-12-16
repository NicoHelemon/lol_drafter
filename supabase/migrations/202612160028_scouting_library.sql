begin;
create function public.valid_scout_rank(value text) returns boolean language sql immutable as $$
 select value is null or value in ('Master','Grandmaster','Challenger') or value in
 (select tier||' '||division from unnest(array['Iron','Bronze','Silver','Gold','Platinum','Emerald','Diamond']) tier cross join unnest(array['IV','III','II','I']) division)
$$;
create table public.scout_players(
 id uuid primary key default gen_random_uuid(),owner_id uuid not null references auth.users(id) on delete cascade,
 name text not null check(length(trim(name)) between 1 and 32),main_role text not null check(main_role in ('Top','Jungle','Mid','ADC','Support')),
 rank text check(public.valid_scout_rank(rank)),role_pools jsonb not null,version integer not null default 1,updated_at timestamptz not null default now()
);
create table public.scout_teams(
 id uuid primary key default gen_random_uuid(),owner_id uuid not null references auth.users(id) on delete cascade,
 name text not null check(length(trim(name)) between 1 and 32),roster jsonb not null,version integer not null default 1,updated_at timestamptz not null default now()
);
create index scout_players_owner_name on public.scout_players(owner_id,name);
create index scout_teams_owner_name on public.scout_teams(owner_id,name);
alter table public.scout_players enable row level security;
alter table public.scout_teams enable row level security;
create policy own_scout_players on public.scout_players for select to authenticated using(owner_id=auth.uid() and public.is_registered_account());
create policy own_scout_teams on public.scout_teams for select to authenticated using(owner_id=auth.uid() and public.is_registered_account());
revoke all on public.scout_players,public.scout_teams from public,anon,authenticated;
grant select on public.scout_players,public.scout_teams to authenticated;

create function public.lock_scout_library() returns void language plpgsql security definer set search_path=public as $$
begin
 if not public.is_registered_account() then raise exception 'Sign in to manage players and teams';end if;
 perform pg_advisory_xact_lock(hashtextextended(auth.uid()::text,286104));
end $$;
create function public.save_scout_player(player_id uuid,new_name text,new_role text,new_rank text,new_pools jsonb,expected_version integer) returns jsonb
language plpgsql security definer set search_path=public as $$
declare p public.scout_players;r text;
begin
 perform public.lock_scout_library();
 if new_name is null or length(trim(new_name)) not between 1 and 32 then raise exception 'Choose a player name between 1 and 32 characters';end if;
 if new_role is null or new_role not in ('Top','Jungle','Mid','ADC','Support') or not public.valid_scout_rank(new_rank) then raise exception 'Invalid role or rank';end if;
 if jsonb_typeof(new_pools) is distinct from 'object' or (select count(*) from jsonb_object_keys(new_pools))<>5 then raise exception 'Provide pools for all five roles';end if;
 foreach r in array array['Top','Jungle','Mid','ADC','Support'] loop
  if not new_pools ? r then raise exception 'Provide pools for all five roles';end if;perform public.validate_role_pool(new_pools->r);
 end loop;
 if player_id is null then
  if expected_version is distinct from 0 then raise exception 'Conflict: reload the library';end if;
  insert into public.scout_players(owner_id,name,main_role,rank,role_pools) values(auth.uid(),trim(new_name),new_role,new_rank,new_pools) returning * into p;
 else
  select * into p from public.scout_players where id=player_id and owner_id=auth.uid() for update;
  if not found then raise exception 'Player not found in your library';end if;
  if p.version is distinct from expected_version then raise exception 'Conflict: player updated. Reload the library.';end if;
  update public.scout_players set name=trim(new_name),main_role=new_role,rank=new_rank,role_pools=new_pools,version=version+1,updated_at=now() where id=p.id returning * into p;
 end if;return to_jsonb(p);
end $$;
create function public.save_scout_team(team_id uuid,new_name text,new_roster jsonb,expected_version integer) returns jsonb
language plpgsql security definer set search_path=public as $$
declare t public.scout_teams;r text;pid uuid;
begin
 perform public.lock_scout_library();
 if new_name is null or length(trim(new_name)) not between 1 and 32 then raise exception 'Choose a team name between 1 and 32 characters';end if;
 if jsonb_typeof(new_roster) is distinct from 'object' or (select count(*) from jsonb_object_keys(new_roster))<>5
  or (select count(distinct value) from jsonb_each_text(new_roster))<>5 then raise exception 'Choose five different players, one per role';end if;
 foreach r in array array['Top','Jungle','Mid','ADC','Support'] loop
  if not new_roster ? r or jsonb_typeof(new_roster->r)<>'string' then raise exception 'Choose a player for each role';end if;
  begin pid=(new_roster->>r)::uuid;exception when invalid_text_representation then raise exception 'Invalid player';end;
  if not exists(select 1 from public.scout_players where id=pid and owner_id=auth.uid()) then raise exception 'Player not found in your library';end if;
 end loop;
 if team_id is null then
  if expected_version is distinct from 0 then raise exception 'Conflict: reload the library';end if;
  insert into public.scout_teams(owner_id,name,roster) values(auth.uid(),trim(new_name),new_roster) returning * into t;
 else
  select * into t from public.scout_teams where id=team_id and owner_id=auth.uid() for update;
  if not found then raise exception 'Team not found in your library';end if;
  if t.version is distinct from expected_version then raise exception 'Conflict: team updated. Reload the library.';end if;
  update public.scout_teams set name=trim(new_name),roster=new_roster,version=version+1,updated_at=now() where id=t.id returning * into t;
 end if;return to_jsonb(t);
end $$;
create function public.delete_scout_entry(entry_id uuid,entry_kind text,expected_version integer) returns void language plpgsql security definer set search_path=public as $$
declare v integer;
begin
 perform public.lock_scout_library();
 if entry_kind='player' then
  select version into v from public.scout_players where id=entry_id and owner_id=auth.uid() for update;
  if not found then raise exception 'Player not found in your library';end if;
  if v is distinct from expected_version then raise exception 'Conflict: reload the library';end if;
  if exists(select 1 from public.scout_teams t,jsonb_each_text(t.roster) p where t.owner_id=auth.uid() and p.value=entry_id::text) then raise exception 'Remove this player from their teams before deleting';end if;
  delete from public.scout_players where id=entry_id and owner_id=auth.uid();
 elsif entry_kind='team' then
  select version into v from public.scout_teams where id=entry_id and owner_id=auth.uid() for update;
  if not found then raise exception 'Team not found in your library';end if;
  if v is distinct from expected_version then raise exception 'Conflict: reload the library';end if;
  delete from public.scout_teams where id=entry_id and owner_id=auth.uid();
 else raise exception 'Invalid library entry';end if;
end $$;

create function public.guard_room_lineups() returns trigger language plpgsql security definer set search_path=public as $$
declare team text;item record;p jsonb;ids text[];
begin
 if tg_op='INSERT' then
  if coalesce(new.state->'lineups','{}')<>'{}'::jsonb or coalesce(new.state->'lineupTeams','{}')<>'{}'::jsonb then raise exception 'Import players after creating the room';end if;
 elsif (new.state->'lineups' is distinct from old.state->'lineups' or new.state->'lineupTeams' is distinct from old.state->'lineupTeams') and
  (old.host_id is distinct from auth.uid() or old.state->>'phase'<>'setup' or new.state->>'phase'<>'setup') then raise exception 'Only the host can import profiles in the lobby';end if;
 if jsonb_typeof(coalesce(new.state->'lineups','{}'))<>'object' or exists(select 1 from jsonb_object_keys(coalesce(new.state->'lineups','{}')) t where t not in ('ally','enemy')) then raise exception 'Invalid imported players';end if;
 foreach team in array array['ally','enemy'] loop
  if jsonb_typeof(coalesce(new.state->'lineups'->team,'{}'))<>'object' then raise exception 'Invalid imported players';end if;ids='{}';
  for item in select * from jsonb_each(coalesce(new.state->'lineups'->team,'{}')) loop
   p=item.value;
   if item.key not in ('Top','Jungle','Mid','ADC','Support') or jsonb_typeof(p)<>'object' or jsonb_typeof(p->'name') is distinct from 'string' or jsonb_typeof(p->'id') is distinct from 'string' or coalesce(p->>'id','')!~'^[a-f0-9-]{36}$'
    or coalesce(length(trim(p->>'name')),0) not between 1 and 32 or coalesce(p->>'main_role','') not in ('Top','Jungle','Mid','ADC','Support')
    or not public.valid_scout_rank(p->>'rank') or p->>'id'=any(ids) then raise exception 'Invalid or duplicate imported player';end if;
   ids=array_append(ids,p->>'id');
  end loop;
 end loop;
 if jsonb_typeof(coalesce(new.state->'lineupTeams','{}'))<>'object' then raise exception 'Invalid imported teams';end if;
 for item in select * from jsonb_each(coalesce(new.state->'lineupTeams','{}')) loop
  if item.key not in ('ally','enemy') or jsonb_typeof(item.value)<>'object' or jsonb_typeof(item.value->'name') is distinct from 'string'
   or coalesce(length(trim(item.value->>'name')),0) not between 1 and 32 or coalesce(item.value->>'id','')!~'^[a-f0-9-]{36}$' then raise exception 'Invalid imported team';end if;
 end loop;
 if new.state->>'draftMode'='ranked' and new.state->>'phase'='setup' and coalesce(new.state->'lineups'->'enemy','{}')<>'{}'::jsonb then raise exception 'Enemy profiles are available in the tournament lobby';end if;
 return new;
end $$;
create trigger aab_guard_room_lineups before insert or update of state on public.rooms for each row execute function public.guard_room_lineups();

create or replace function public.reconcile_role_pools() returns trigger language plpgsql set search_path=public as $$
declare pools jsonb;p jsonb;
begin
 perform public.validate_role_pools(new.state->'rolePools');pools=new.state->'rolePools';
 if tg_op='UPDATE' then
  pools=coalesce(pools,old.state->'rolePools');
  for p in select value from jsonb_array_elements(old.state->'players') loop
   if p->>'role' is not null and new.state->'lineups'->'ally'->(p->>'role') is null and not exists(select 1 from jsonb_array_elements(new.state->'players') n where n->>'role'=p->>'role') then
    pools=coalesce(pools,'{}');pools=jsonb_set(pools,'{ally}',coalesce(pools->'ally','{}'));pools=jsonb_set(pools,array['ally',p->>'role'],'[]');
   end if;
  end loop;
 end if;
 if pools is not null then
  for p in select value from jsonb_array_elements(new.state->'players') loop
   if p->>'role' is not null and new.state->'lineups'->'ally'->(p->>'role') is null then pools=pools#-array['ally',p->>'role'];end if;
  end loop;new.state=jsonb_set(new.state,'{rolePools}',pools);
 end if;return new;
end $$;

create function public.import_scouting(room_id uuid,target_team text,target_role text,player_id uuid,team_id uuid,expected_version integer) returns jsonb
language plpgsql security definer set search_path=public as $$
declare r public.rooms;s jsonb;mapping jsonb;t public.scout_teams;p public.scout_players;seat record;lineups jsonb;pools jsonb;labels jsonb;
begin
 if player_id is not null or team_id is not null then perform public.lock_scout_library();end if;
 select * into r from public.rooms where id=room_id for update;
 if not found or not public.is_room_member(room_id) or r.host_id<>auth.uid() then raise exception 'Only the host can import profiles';end if;
 if r.version is distinct from expected_version then raise exception 'Conflict: room updated. Please try again.';end if;
 if r.state->>'phase'<>'setup' then raise exception 'Import profiles in the lobby';end if;
 if target_team is null or target_team not in ('ally','enemy') or (target_team='enemy' and r.state->>'draftMode'='ranked') then raise exception 'Invalid team for this lobby';end if;
 if team_id is not null and player_id is null and target_role is null then
  select * into t from public.scout_teams where id=team_id and owner_id=auth.uid();if not found then raise exception 'Team not found in your library';end if;mapping=t.roster;
 elsif team_id is null and target_role in ('Top','Jungle','Mid','ADC','Support') then mapping=jsonb_build_object(target_role,player_id);
 else raise exception 'Choose a player or a complete team';end if;
 s=r.state;lineups=coalesce(s->'lineups','{}');lineups=jsonb_set(lineups,array[target_team],coalesce(lineups->target_team,'{}'));
 pools=coalesce(s->'rolePools','{}');pools=jsonb_set(pools,array[target_team],coalesce(pools->target_team,'{}'));
 for seat in select * from jsonb_each_text(mapping) loop
  if seat.value is null then lineups=lineups#-array[target_team,seat.key];pools=jsonb_set(pools,array[target_team,seat.key],'[]');
  else
   select * into p from public.scout_players where id=seat.value::uuid and owner_id=auth.uid();if not found then raise exception 'Player not found in your library';end if;
   lineups=jsonb_set(lineups,array[target_team,seat.key],jsonb_build_object('id',p.id,'name',p.name,'main_role',p.main_role,'rank',p.rank));
   pools=jsonb_set(pools,array[target_team,seat.key],coalesce(p.role_pools->seat.key,'[]'));
  end if;
 end loop;
 labels=coalesce(s->'lineupTeams','{}');
 if team_id is not null then labels=jsonb_set(labels,array[target_team],jsonb_build_object('id',t.id,'name',t.name));else labels=labels-target_team;end if;
 s=jsonb_set(jsonb_set(jsonb_set(s,'{lineups}',lineups),'{lineupTeams}',labels),'{rolePools}',pools);
 perform public.validate_draft(s);update public.rooms set state=s,version=version+1 where id=r.id returning * into r;return to_jsonb(r);
end $$;

-- Keep existing candidate permissions; only the storage location changes for imported seats.
do $$declare definition text;begin
 definition=pg_get_functiondef('public.set_role_candidates(uuid,text,text,jsonb,integer)'::regprocedure);
 definition=replace(definition,'if p is not null then','if p is not null and s->''lineups''->team->role is null then');
 if position('lineups' in definition)=0 then raise exception 'Unexpected candidate function definition';end if;execute definition;
 definition=pg_get_functiondef('public.add_role_candidate(uuid,text,text,text,integer)'::regprocedure);
 definition=replace(definition,'pool=coalesce(owner->''pool'',s->''rolePools''->seat_team->seat_role,''[]''::jsonb);',
  'pool=case when s->''lineups''->seat_team->seat_role is not null then coalesce(s->''rolePools''->seat_team->seat_role,''[]''::jsonb) else coalesce(owner->''pool'',s->''rolePools''->seat_team->seat_role,''[]''::jsonb) end;');
 definition=replace(definition,'if owner is not null then','if owner is not null and s->''lineups''->seat_team->seat_role is null then');
 if position('pool=case when' in definition)=0 then raise exception 'Unexpected candidate addition definition';end if;execute definition;
end $$;
revoke all on function public.lock_scout_library(),public.guard_room_lineups() from public,anon,authenticated;
revoke all on function public.save_scout_player(uuid,text,text,text,jsonb,integer),public.save_scout_team(uuid,text,jsonb,integer),public.delete_scout_entry(uuid,text,integer),public.import_scouting(uuid,text,text,uuid,uuid,integer) from public,anon;
grant execute on function public.save_scout_player(uuid,text,text,text,jsonb,integer),public.save_scout_team(uuid,text,jsonb,integer),public.delete_scout_entry(uuid,text,integer),public.import_scouting(uuid,text,text,uuid,uuid,integer) to authenticated;
notify pgrst,'reload schema';
commit;
