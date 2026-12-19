begin;
-- Personal space remains implicit. No data rewrite or account bootstrap required.
create table public.scout_libraries(
 id uuid primary key default gen_random_uuid(), name text not null check(length(trim(name)) between 1 and 32),
 owner uuid not null references auth.users(id) on delete restrict,
 invitation uuid unique, expires timestamptz, revision bigint not null default 1
);
create table public.scout_members(
 library uuid references public.scout_libraries on delete cascade,
 account uuid references auth.users on delete cascade,
 handle uuid unique not null default gen_random_uuid(),
 primary key(library,account)
);
create index scout_member_lookup on public.scout_members(account);
create table public.scout_leases(
 library uuid, kind text check(kind in ('player','team')), item uuid, account uuid not null,
 ticket uuid not null default gen_random_uuid(), deadline timestamptz not null,
 primary key(library,kind,item),
 foreign key(library,account) references public.scout_members on delete cascade
);
alter table public.scout_libraries enable row level security;
alter table public.scout_members enable row level security;
alter table public.scout_leases enable row level security;
revoke all on public.scout_libraries,public.scout_members,public.scout_leases from public,anon,authenticated;
alter table public.scout_players alter owner_id drop not null,
 add library_id uuid references public.scout_libraries on delete cascade,
 add updated_by uuid references public.scout_members(handle) on delete set null,
 add constraint player_scope check(num_nonnulls(owner_id,library_id)=1);
alter table public.scout_teams alter owner_id drop not null,
 add library_id uuid references public.scout_libraries on delete cascade,
 add updated_by uuid references public.scout_members(handle) on delete set null,
 add constraint team_scope check(num_nonnulls(owner_id,library_id)=1);
create index scout_player_space on public.scout_players(library_id);
create index scout_team_space on public.scout_teams(library_id);

-- Internal helpers. All mutations serialize briefly per library, never per editing session.
create function public.scout_access(space uuid) returns uuid language plpgsql security definer set search_path=public as $$
declare actor uuid;
begin
 if not public.is_registered_account() then raise exception 'Sign in with a verified account';end if;
 perform from scout_libraries where id=space for update;
 select handle into actor from scout_members where library=space and account=auth.uid();
 if actor is null then raise exception 'Library access lost';end if;
 return actor;
end $$;
create function public.scout_spaces() returns jsonb language sql stable security definer set search_path=public as $$
 select coalesce(jsonb_agg(jsonb_build_object('id',l.id,'name',l.name,'owner',l.owner=auth.uid()) order by l.name,l.id),'[]')
 from scout_libraries l join scout_members m on m.library=l.id
 where m.account=auth.uid() and public.is_registered_account()
$$;
create function public.scout_invitation(code uuid, accept_link boolean) returns jsonb language plpgsql security definer set search_path=public as $$
declare l scout_libraries; joined boolean;
begin
 select * into l from scout_libraries where invitation=code for update;
 if not found then raise exception 'Invitation unavailable. Ask the owner for a new link.';end if;
 select exists(select from scout_members where library=l.id and account=auth.uid()) into joined;
 if not joined and l.expires<=clock_timestamp() then raise exception 'Invitation expired. Ask the owner for a new link.';end if;
 if accept_link then
  if not public.is_registered_account() then raise exception 'Sign in with a verified account';end if;
  insert into scout_members(library,account) values(l.id,auth.uid()) on conflict do nothing;
  joined=true;
 end if;
 return jsonb_build_object('name',l.name,'joined',joined,'id',case when joined then l.id end);
end $$;
create function public.scout_manage(space uuid, action text, label text default null, person uuid default null, counts jsonb default null)
returns uuid language plpgsql security definer set search_path=public as $$
declare l scout_libraries;target uuid;
begin
 if not public.is_registered_account() then raise exception 'Sign in with a verified account'; end if;
 if action='create' then
  insert into scout_libraries(name,owner) values(trim(label),auth.uid()) returning * into l;
  insert into scout_members(library,account) values(l.id,auth.uid());
  return l.id;
 end if;
 perform scout_access(space);
 select * into l from scout_libraries where id=space;
 if action='leave' then
  if l.owner=auth.uid() then raise exception 'Transfer ownership first';end if;
  delete from scout_members where library=space and account=auth.uid();
  return null;
 end if;
 if l.owner<>auth.uid() then raise exception 'Owner only';end if;
 if action='rename' then update scout_libraries set name=trim(label) where id=space;
 elsif action='invite' then update scout_libraries set invitation=gen_random_uuid(),expires=clock_timestamp()+interval '7 days' where id=space;
 elsif action='revoke' then update scout_libraries set invitation=null,expires=null where id=space;
 elsif action in ('remove','transfer') then
  select account into target from scout_members where library=space and handle=person and account<>auth.uid();
  if not found then raise exception 'Choose another member';end if;
  update scout_libraries set invitation=null,expires=null where id=space;
  if action='transfer' then update scout_libraries set owner=target where id=space;
  else delete from scout_members where library=space and handle=person;end if;
 elsif action='delete' then
  if l.name is distinct from label or counts is distinct from jsonb_build_array(
   (select count(*) from scout_players where library_id=space),(select count(*) from scout_teams where library_id=space))
  then raise exception 'Check the library name and current counts';end if;
  delete from scout_libraries where id=space;return null;
 else raise exception 'Unknown action';end if;
 return space;
end $$;

-- Only membership handles and display names cross the boundary. No lease tickets in snapshots.
create function public.scout_snapshot(space uuid, known bigint default null) returns jsonb language plpgsql stable security definer set search_path=public as $$
declare l scout_libraries; actor uuid;result jsonb;
begin
 select handle into actor from scout_members where library=space and account=auth.uid();
 if actor is null or not public.is_registered_account() then raise exception 'Library access lost';end if;
 select * into l from scout_libraries where id=space;
 result=jsonb_build_object('revision',l.revision,'name',l.name,'owner',l.owner=auth.uid(),
 'members',(select jsonb_agg(jsonb_build_object('id',m.handle,'name',coalesce(nullif(p.display_name,''),'Member'),
 'self',m.handle=actor,'owner',m.account=l.owner) order by m.account=l.owner desc,m.handle)
 from scout_members m left join user_profiles p on p.user_id=m.account where m.library=space),
 'leases',coalesce((select jsonb_agg(jsonb_build_object('id',e.item,'kind',e.kind,'by',m.handle))
 from scout_leases e join scout_members m using(library,account) where e.library=space and e.deadline>now()),'[]'));
 if l.owner=auth.uid() and l.expires>now() then result=result||jsonb_build_object('code',l.invitation,'expires',l.expires);end if;
 if l.revision is distinct from known then
  result=result||jsonb_build_object('players',coalesce((select jsonb_agg(to_jsonb(p)-'owner_id') from scout_players p where library_id=space),'[]'),
  'teams',coalesce((select jsonb_agg(to_jsonb(t)-'owner_id') from scout_teams t where library_id=space),'[]'));
 end if;
 return result;
end $$;
create function public.scout_edit(space uuid, category text, entry_id uuid, expected integer, operation text, lease uuid default null)
returns uuid language plpgsql security definer set search_path=public as $$
declare current_version integer; e scout_leases;
begin
 perform scout_access(space);
 if operation='release' then
  delete from scout_leases where library=space and kind=category and item=entry_id and account=auth.uid() and ticket=lease;
  return null;
 end if;
 if category='player' then select version into current_version from scout_players where library_id=space and id=entry_id;
 elsif category='team' then select version into current_version from scout_teams where library_id=space and id=entry_id;end if;
 if current_version is null or current_version is distinct from expected then raise exception 'Conflict: saved version changed. Keep your draft or reload.';end if;
 select * into e from scout_leases where library=space and kind=category and item=entry_id;
 if operation='acquire' and (not found or e.deadline<=clock_timestamp()) then
  insert into scout_leases(library,kind,item,account,deadline) values(space,category,entry_id,auth.uid(),clock_timestamp()+interval '90 seconds')
  on conflict(library,kind,item) do update set account=excluded.account,ticket=excluded.ticket,deadline=excluded.deadline returning * into e;
 elsif e.ticket is null or e.account<>auth.uid() or e.ticket is distinct from lease or e.deadline<=clock_timestamp()
 then raise exception 'Editing unavailable. Check the latest version and try again.';
 elsif operation='renew' then update scout_leases set deadline=clock_timestamp()+interval '90 seconds' where library=space and kind=category and item=entry_id;
 end if;
 return e.ticket;
end $$;

create function public.scout_write(space uuid, category text, payload jsonb, lease uuid default null, removing boolean default false, affected jsonb default '{}')
returns jsonb language plpgsql security definer set search_path=public as $$
declare actor uuid; item_id uuid=nullif(payload->>'id','')::uuid; v integer=(payload->>'version')::integer;
 label text=trim(payload->>'name'); pools jsonb=payload->'role_pools'; roster_data jsonb=payload->'roster'; r text;
 p scout_players;t scout_teams; result jsonb; actual jsonb;
begin
 actor=scout_access(space);
 if category is null or category not in ('player','team') then raise exception 'Unknown category';end if;
 if item_id is not null then
  perform scout_edit(space,category,item_id,v,'check',lease);
 elsif removing or v is distinct from 0 then raise exception 'Invalid new entry';end if;
 if removing and category='player' then
  select coalesce(jsonb_object_agg(s.id,s.version),'{}') into actual from scout_teams s where library_id=space
  and exists(select from jsonb_each_text(s.roster) where value=item_id::text);
  if actual is distinct from affected then raise exception 'Team assignments changed. Review them before deleting.';end if;
  if exists(select from scout_leases where library=space and kind='team' and actual ? item::text and deadline>clock_timestamp())
  then raise exception 'A team using this player is being edited. Try again later.';end if;
  update scout_teams s set roster=(select jsonb_object_agg(key,case when value=to_jsonb(item_id) then 'null'::jsonb else value end) from jsonb_each(s.roster)),
   updated_at=now(),updated_by=actor,version=version+1 where library_id=space and actual ? s.id::text;
  delete from scout_players where id=item_id and library_id=space;
 elsif removing then delete from scout_teams where id=item_id and library_id=space;
 elsif category='player' then
  if jsonb_typeof(pools) is distinct from 'object' or (select count(*) from jsonb_object_keys(pools))<>5 then raise exception 'Invalid pools';end if;
  foreach r in array array['Top','Jungle','Mid','ADC','Support'] loop
   if not pools ? r then raise exception 'Missing pool';end if;
   perform public.validate_role_pool(pools->r);
  end loop;
  if item_id is null then
   insert into scout_players(library_id,name,rank,main_role,role_pools,updated_by)
   values(space,label,payload->>'rank',payload->>'main_role',pools,actor) returning * into p;
  else
   update scout_players set name=label,rank=payload->>'rank',main_role=payload->>'main_role',role_pools=pools,
   updated_by=actor,updated_at=now(),version=version+1 where id=item_id and library_id=space returning * into p;
  end if;
  result=to_jsonb(p)-'owner_id';
 else
  if not valid_scout_roster(roster_data) or exists(select from jsonb_each_text(roster_data) s where s.value is not null
    and not exists(select from scout_players where id=s.value::uuid and library_id=space))
  then raise exception 'Choose different players from this library';end if;
  if item_id is null then
   insert into scout_teams(library_id,name,roster,updated_by) values(space,label,roster_data,actor) returning * into t;
  else
   update scout_teams set name=label,roster=roster_data,updated_by=actor,updated_at=now(),version=version+1
    where id=item_id and library_id=space returning * into t;
  end if;
  result=to_jsonb(t)-'owner_id';
 end if;
 perform scout_edit(space,category,item_id,v,'release',lease);
 update scout_libraries set revision=revision+1 where id=space;
 return result;
end $$;

create function public.scout_copy(source_id uuid,destination uuid,entry_id uuid,expected integer,allow_duplicate boolean default false)
returns void language plpgsql security definer set search_path=public as $$
declare p scout_players;
begin
 if source_id is not distinct from destination then raise exception 'Choose a different library';end if;
 if source_id is null or destination is null then perform lock_scout_library();end if;
 -- Always lock shared scopes in UUID order.
 perform scout_access(id) from (select unnest(array[source_id,destination]) id order by 1) spaces where id is not null;
 select * into p from scout_players where id=entry_id and version=expected and
 (library_id=source_id or (source_id is null and owner_id=auth.uid()));
 if not found then raise exception 'Source unavailable or changed';end if;
 if allow_duplicate is not true and exists(select from scout_players where lower(name)=lower(p.name) and
  (library_id=destination or (destination is null and owner_id=auth.uid())))
 then raise exception 'Duplicate name';end if;
 if destination is null then perform save_scout_player(null,p.name,p.main_role,p.rank,p.role_pools,0);
 else perform scout_write(destination,'player',jsonb_build_object('name',p.name,'version',0,'rank',p.rank,'main_role',p.main_role,'role_pools',p.role_pools));end if;
end $$;

-- Reuse the 030 snapshot path, with an explicit, membership-checked shared scope.
create function public.scout_import(space uuid,room_id uuid,target_team text,target_role text,player_id uuid,team_id uuid,expected_version integer,entry_version integer) returns jsonb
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
   select * into p from public.scout_players where id=seat.value::uuid and library_id=space;if not found then raise exception 'Player not found in your library';end if;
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
revoke all on function public.scout_access from public,anon,authenticated;
revoke all on function public.scout_spaces from public,anon,authenticated;
grant execute on function public.scout_spaces to authenticated;
revoke all on function public.scout_snapshot from public,anon,authenticated;
grant execute on function public.scout_snapshot to authenticated;
revoke all on function public.scout_manage from public,anon,authenticated;
grant execute on function public.scout_manage to authenticated;
revoke all on function public.scout_invitation from public,anon,authenticated;
grant execute on function public.scout_invitation to authenticated;
revoke all on function public.scout_edit from public,anon,authenticated;
grant execute on function public.scout_edit to authenticated;
revoke all on function public.scout_write from public,anon,authenticated;
grant execute on function public.scout_write to authenticated;
revoke all on function public.scout_copy from public,anon,authenticated;
grant execute on function public.scout_copy to authenticated;
revoke all on function public.scout_import from public,anon,authenticated;
grant execute on function public.scout_import to authenticated;
notify pgrst,'reload schema';
commit;
