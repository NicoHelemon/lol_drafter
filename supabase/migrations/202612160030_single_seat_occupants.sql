-- One occupant per allied role: an imported profile replaces the person, and a self-claim replaces the profile.
-- No saved account pools, source scouting profiles, picks or statistics are modified.
begin;
create or replace function public.apply_personal_pools(before_state jsonb,after_state jsonb) returns jsonb language plpgsql security definer set search_path=public as $$
declare member jsonb;old_role text;preferences jsonb;items jsonb='[]';
begin
 for member in select value from jsonb_array_elements(after_state->'players') loop
  select p->>'role' into old_role from jsonb_array_elements(before_state->'players') p where p->>'id'=member->>'id';
  if member->>'role' is not null and member->>'role' is distinct from old_role then
   -- Preserve ordinary guest role-move behavior; a virtual-seat takeover starts from personal defaults only.
   if before_state->'lineups'->'ally'->(member->>'role') is not null then member=jsonb_set(member,'{pool}','[]');end if;
   select profile.role_pools into preferences from public.user_profiles profile join auth.users u on u.id=profile.user_id where profile.user_id=(member->>'id')::uuid and not coalesce(u.is_anonymous,true) and u.email_confirmed_at is not null;
   if found then member=jsonb_set(member,'{pool}',coalesce(preferences->(member->>'role'),'[]'));end if;
   if after_state->'lineups'->'ally'->(member->>'role') is not null then
    after_state=after_state#-array['lineups','ally',member->>'role'];
    after_state=after_state#-array['lineupTeams','ally'];
   end if;
  end if;
  items=items||jsonb_build_array(member);
 end loop;
 return jsonb_set(after_state,'{players}',items);
end $$;
create or replace function public.guard_room_lineups() returns trigger language plpgsql security definer set search_path=public as $$
declare team text;item record;p jsonb;ids text[];expected jsonb;
begin
 if tg_op='INSERT' then
  if coalesce(new.state->'lineups','{}')<>'{}'::jsonb or coalesce(new.state->'lineupTeams','{}')<>'{}'::jsonb then raise exception 'Import players after creating the room';end if;
 elsif (new.state->'lineups' is distinct from old.state->'lineups' or new.state->'lineupTeams' is distinct from old.state->'lineupTeams') and
  (old.host_id is distinct from auth.uid() or old.state->>'phase'<>'setup' or new.state->>'phase'<>'setup') then
  -- Taking a virtual seat may only REMOVE the bindings of the newly occupied roles.
  -- The existing role guards still enforce self-claims, free seats and swap consent.
  expected=public.apply_personal_pools(old.state,jsonb_set(old.state,'{players}',new.state->'players'));
  if auth.uid() is null or not public.is_room_member(old.id) or old.state->'phase' is distinct from new.state->'phase'
   or new.state->'lineups' is distinct from expected->'lineups'
   or new.state->'lineupTeams' is distinct from expected->'lineupTeams'
  then raise exception 'Only the host can import profiles in the lobby';end if;
 end if;
 if exists(select 1 from jsonb_array_elements(new.state->'players') member where member->>'role' is not null and new.state->'lineups'->'ally'->(member->>'role') is not null) then
  raise exception 'A role has either a participant or an imported profile';
 end if;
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
 return new;
end $$;
create or replace function public.import_scouting(room_id uuid,target_team text,target_role text,player_id uuid,team_id uuid,expected_version integer) returns jsonb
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
   if target_team='ally' then
    select jsonb_set(s,'{players}',jsonb_agg(case when member->>'role'=seat.key then jsonb_set(jsonb_set(member,'{role}','null'),'{pool}','[]') else member end order by pos)) into s
     from jsonb_array_elements(s->'players') with ordinality x(member,pos);
   end if;
  end if;
 end loop;
 labels=coalesce(s->'lineupTeams','{}');
 if team_id is not null then labels=jsonb_set(labels,array[target_team],jsonb_build_object('id',t.id,'name',t.name));else labels=labels-target_team;end if;
 s=jsonb_set(jsonb_set(jsonb_set(s,'{lineups}',lineups),'{lineupTeams}',labels),'{rolePools}',pools);
 perform public.validate_draft(s);update public.rooms set state=s,version=version+1 where id=r.id returning * into r;return to_jsonb(r);
end $$;


-- Upgrade existing dual-occupant rooms atomically. Preserve virtual profiles and the current draft;
-- real participants become observers and the host remains host. Rebase role-dependent undo history.
-- ALTER TABLE holds the room lock until COMMIT; no client can bypass the temporarily disabled guards.
alter table public.rooms disable trigger aab_guard_room_lineups;
alter table public.rooms disable trigger guard_live_roles;
update public.rooms r set state=jsonb_set(r.state,'{players}',(
 select jsonb_agg(case when member->>'role' is not null and r.state->'lineups'->'ally'->(member->>'role') is not null
  then jsonb_set(jsonb_set(member,'{role}','null'),'{pool}','[]') else member end order by pos)
 from jsonb_array_elements(r.state->'players') with ordinality x(member,pos))),version=version+1
where exists(select 1 from jsonb_array_elements(r.state->'players') member where member->>'role' is not null and r.state->'lineups'->'ally'->(member->>'role') is not null);
alter table public.rooms enable trigger guard_live_roles;
alter table public.rooms enable trigger aab_guard_room_lineups;
revoke all on function public.apply_personal_pools(jsonb,jsonb),public.guard_room_lineups() from public,anon,authenticated;
revoke all on function public.import_scouting(uuid,text,text,uuid,uuid,integer) from public,anon,authenticated;
grant execute on function public.import_scouting(uuid,text,text,uuid,uuid,integer) to authenticated;
notify pgrst,'reload schema';
commit;
