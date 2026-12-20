begin;
-- Explicit references. A grant belongs to one membership and cannot survive it.
create table public.scout_links(
 id uuid primary key default gen_random_uuid(),
 library uuid not null,
 account uuid not null references public.user_profiles(user_id) on delete cascade,
 unique(library,account),
 foreign key(library,account) references public.scout_members(library,account) on delete cascade
);
create index scout_links_account on public.scout_links(account);
alter table public.scout_links enable row level security;
revoke all on public.scout_links from public,anon,authenticated;

-- Private rosters retain the original constraint. Shared references may also be profile:<grant UUID>.
create function public.valid_shared_roster(value_in jsonb) returns boolean
language sql immutable set search_path=pg_catalog as $$
 select case when jsonb_typeof(value_in) is distinct from 'object' then false else
 value_in ?& array['Top','Jungle','Mid','ADC','Support'] and
 (select count(*)=5 and count(value)=count(distinct value)
 and coalesce(bool_and(value ~ '^(profile:)?[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'),true)
 from jsonb_each_text(value_in)) end
$$;
alter table public.scout_teams drop constraint valid_roster,
 add constraint valid_roster check(case when library_id is null then public.valid_scout_roster(roster) else public.valid_shared_roster(roster) end);

-- Revocation takes priority over editing. Membership/profile deletion follows the same path.
create function public.release_scout_link() returns trigger language plpgsql security definer set search_path=public as $$
declare ref text='profile:'||old.id; actor uuid;
begin
 update scout_libraries set revision=revision+1 where id=old.library;
 if not found then return old;end if;
 select handle into actor from scout_members where library=old.library and account=auth.uid();
 with changed as (
  update scout_teams t set
   roster=(select jsonb_object_agg(key,case when value=to_jsonb(ref) then 'null'::jsonb else value end) from jsonb_each(t.roster)),
   version=version+1,updated_at=now(),updated_by=actor
  where library_id=old.library and exists(select from jsonb_each_text(t.roster) where value=ref)
  returning id
 )
 delete from scout_leases where library=old.library and kind='team' and item in(select id from changed);
 return old;
end $$;
revoke all on function public.release_scout_link from public,anon,authenticated;
create trigger release_scout_link after delete on public.scout_links for each row execute function public.release_scout_link();

create function public.scout_consent(space uuid, sharing boolean, previous text default null) returns void
language plpgsql security definer set search_path=public as $$
begin
 perform scout_access(space);
 if sharing then
  if not exists(select from user_profiles where user_id=auth.uid()) then raise exception 'Set up your profile first';end if;
  insert into scout_links(library,account) values(space,auth.uid()) on conflict do nothing;
  if found then update scout_libraries set revision=revision+1 where id=space;end if;
 elsif sharing is false then
  delete from scout_links where library=space and account=auth.uid() and 'profile:'||id=previous;
  if not found then raise exception 'Sharing changed. Refresh and try again.';end if;
 else raise exception 'Choose a sharing preference';end if;
end $$;

create function public.scout_permissions() returns jsonb language sql stable security definer set search_path=public as $$
 select coalesce(jsonb_agg(jsonb_build_object('id',l.id,'name',l.name,'ref','profile:'||g.id,
  'teams',coalesce((select jsonb_agg(t.name order by t.name) from scout_teams t where t.library_id=l.id
    and exists(select from jsonb_each_text(t.roster) where value='profile:'||g.id)),'[]')) order by l.name,l.id),'[]')
 from scout_links g join scout_libraries l on l.id=g.library
 where g.account=auth.uid() and is_registered_account()
$$;

-- Always refresh this small projection. Profile saves need no library locks or team updates.
create function public.scout_linked_snapshot(space uuid, known bigint default null) returns jsonb
language sql stable security definer set search_path=public as $$
 select scout_snapshot(space,known)||jsonb_build_object('links',
 coalesce((select jsonb_agg(jsonb_build_object('id','profile:'||g.id,'library_id',space,'kind','linked',
   'self',g.account=auth.uid(),'name',p.display_name,'main_role',p.main_role,'rank',p.rank,
   'role_pools',jsonb_build_object('Top','[]'::jsonb,'Jungle','[]'::jsonb,'Mid','[]'::jsonb,'ADC','[]'::jsonb,'Support','[]'::jsonb)||p.role_pools,'version',p.version))
 from scout_links g join user_profiles p on p.user_id=g.account where g.library=space),'[]'))
$$;

-- Keep all 033 checks for normal scouting operations. Legacy writers cannot clear mixed teams.
alter function public.scout_write rename to write_scout_record;
revoke all on function public.write_scout_record from public,anon,authenticated;
create function public.scout_write(space uuid, category text, payload jsonb, lease uuid default null, removing boolean default false, affected jsonb default '{}')
returns jsonb language plpgsql security definer set search_path=public as $$
begin
 perform scout_access(space);
 if category='team' and exists(select from scout_teams t,jsonb_each_text(t.roster) s
   where library_id=space and t.id=nullif(payload->>'id','')::uuid and s.value like 'profile:%')
 then raise exception 'Reload Draftroom to edit mixed teams';end if;
 if payload->>'kind'='linked' then raise exception 'Linked profiles are read only';end if;
 return write_scout_record(space,category,payload,lease,removing,affected);
end $$;

create function public.scout_save_team(space uuid,payload jsonb,lease uuid default null,removing boolean default false)
returns jsonb language plpgsql security definer set search_path=public as $$
declare actor uuid; tid uuid=nullif(payload->>'id','')::uuid; v integer=(payload->>'version')::int;
 team_name text=trim(payload->>'name'); seats jsonb=payload->'roster'; saved scout_teams;
begin
 actor=scout_access(space);
 if removing then return write_scout_record(space,'team',payload,lease,true);end if;
 if not valid_shared_roster(seats) or exists(select from jsonb_each_text(seats) s where s.value is not null
  and not exists(select from scout_players where library_id=space and id::text=s.value)
  and not exists(select from scout_links where library=space and 'profile:'||id=s.value))
 then raise exception 'A player is no longer available in this library. Review the team.';end if;
 if tid is null then
  if v is distinct from 0 then raise exception 'Invalid new team';end if;
  insert into scout_teams(library_id,name,roster,updated_by) values(space,team_name,seats,actor) returning * into saved;
 else
  perform scout_edit(space,'team',tid,v,'check',lease);
  update scout_teams set name=team_name,roster=seats,updated_by=actor,updated_at=now(),version=version+1
    where id=tid and library_id=space returning * into saved;
  perform scout_edit(space,'team',tid,v,'release',lease);
 end if;
 update scout_libraries set revision=revision+1 where id=space;
 return to_jsonb(saved)-'owner_id';
end $$;

-- 030 guard with one change: explicitly null main role is valid in a snapshot.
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
    or coalesce(length(trim(p->>'name')),0) not between 1 and 32 or (p->'main_role' is distinct from 'null'::jsonb and coalesce(p->>'main_role','') not in ('Top','Jungle','Mid','ADC','Support'))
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

-- 033 import with typed player lookup. Only seat data enters the room.
create function public.scout_import_mixed(space uuid,room_id uuid,target_team text,target_role text,player_id text,team_id uuid,expected_version integer,entry_version integer) returns jsonb
language plpgsql security definer set search_path=public as $$
declare r public.rooms;s jsonb;mapping jsonb;t public.scout_teams;p public.scout_players;seat record;lineups jsonb;pools jsonb;labels jsonb;
begin
 perform public.scout_access(space);
 select * into r from public.rooms where id=room_id for update;
 if not found or not public.is_room_member(room_id) or r.host_id<>auth.uid() then raise exception 'Only the host can import profiles';end if;
 if r.version is distinct from expected_version then raise exception 'Conflict: room updated. Please try again.';end if;
 if r.state->>'phase'<>'setup' then raise exception 'Import profiles in the lobby';end if;
 if target_team is null or target_team not in ('ally','enemy') or (target_team='enemy' and r.state->>'draftMode'='ranked') then raise exception 'Invalid team for this lobby';end if;
 if team_id is not null and player_id is null and target_role is null then
  select * into t from public.scout_teams where id=team_id and library_id=space;if not found then raise exception 'Team not found in your library';end if;if t.version is distinct from entry_version then raise exception 'Team changed. Reopen the selector.';end if;
  if not exists(select from jsonb_each_text(t.roster) where value is not null) then raise exception 'No players added yet';end if;
  mapping=t.roster;
 elsif team_id is null and player_id is not null and target_role in ('Top','Jungle','Mid','ADC','Support') then mapping=jsonb_build_object(target_role,player_id);
 else raise exception 'Choose a player or a team';end if;
 s=r.state;lineups=coalesce(s->'lineups','{}');lineups=jsonb_set(lineups,array[target_team],coalesce(lineups->target_team,'{}'));
 pools=coalesce(s->'rolePools','{}');pools=jsonb_set(pools,array[target_team],coalesce(pools->target_team,'{}'));
 for seat in select * from jsonb_each_text(mapping) loop
  if seat.value is null then lineups=lineups#-array[target_team,seat.key];pools=jsonb_set(pools,array[target_team,seat.key],'[]');
  else
   if seat.value like 'profile:%' then
    select g.id,u.display_name,u.main_role,u.rank,u.role_pools,u.version
    into p.id,p.name,p.main_role,p.rank,p.role_pools,p.version
    from scout_links g join user_profiles u on u.user_id=g.account where g.library=space and 'profile:'||g.id=seat.value;
   else
    select * into p from public.scout_players where id::text=seat.value and library_id=space;
   end if;
   if not found then raise exception 'Player unavailable. Reopen the selector.';end if;
   if team_id is null and p.version is distinct from entry_version then raise exception 'Player changed. Reopen the selector.';end if;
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
revoke all on function public.scout_consent from public,anon;
grant execute on function public.scout_consent to authenticated;
revoke all on function public.scout_permissions from public,anon;
grant execute on function public.scout_permissions to authenticated;
revoke all on function public.scout_linked_snapshot from public,anon;
grant execute on function public.scout_linked_snapshot to authenticated;
revoke all on function public.scout_write from public,anon;
grant execute on function public.scout_write to authenticated;
revoke all on function public.scout_save_team from public,anon;
grant execute on function public.scout_save_team to authenticated;
revoke all on function public.scout_import_mixed from public,anon;
grant execute on function public.scout_import_mixed to authenticated;
notify pgrst,'reload schema';
commit;
