begin;
-- Check existing rows without rewriting them. Only explicit JSON null means vacant.
create function public.valid_scout_roster(roster jsonb) returns boolean
language sql immutable set search_path=pg_catalog as $$
 select case when jsonb_typeof(roster) is distinct from 'object' then false else
  roster ?& array['Top','Jungle','Mid','ADC','Support']
  and (select count(*)=5 and count(value)=count(distinct value)
       and coalesce(bool_and(value ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'),true)
       from jsonb_each_text(roster))
 end
$$;
alter table public.scout_teams add constraint valid_roster check(public.valid_scout_roster(roster));
do $$ begin
 if exists(select from public.scout_teams t cross join lateral jsonb_each_text(t.roster) slot
   where slot.value is not null and not exists(select from public.scout_players p where p.owner_id=t.owner_id and p.id=slot.value::uuid))
 then raise exception 'Resolve invalid scouting references before upgrading'; end if;
end $$;

create or replace function public.save_scout_team(team_id uuid,new_name text,new_roster jsonb,expected_version integer) returns jsonb
language plpgsql security definer set search_path=public as $$
declare t public.scout_teams;r text;pid uuid;
begin
 perform public.lock_scout_library();
 if new_name is null or length(trim(new_name)) not between 1 and 32 then raise exception 'Choose a team name between 1 and 32 characters';end if;
 if not public.valid_scout_roster(new_roster) then raise exception 'Use five roles with different players or null';end if;
 foreach r in array array['Top','Jungle','Mid','ADC','Support'] loop
  if new_roster->>r is null then continue; end if;
  pid=(new_roster->>r)::uuid;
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

-- Keep the old deletion endpoint restrictive for sessions without confirmation metadata.
create function public.delete_scout_player(player_id uuid, expected_version integer, expected_teams jsonb)
returns void language plpgsql security definer set search_path=public as $$
declare affected jsonb;
begin
 perform public.lock_scout_library();
 perform from public.scout_players where owner_id=auth.uid() and id=player_id and version=expected_version for update;
 if not found then raise exception 'Conflict: reload the library'; end if;
 select coalesce(jsonb_object_agg(t.id,t.version),'{}') into affected
 from public.scout_teams t where t.owner_id=auth.uid()
 and exists(select from jsonb_each_text(t.roster) where value=player_id::text);
 if affected is distinct from expected_teams then raise exception 'Conflict: team assignments changed. Reload the library.'; end if;
 update public.scout_teams t set
  roster=(select jsonb_object_agg(key,case when value=to_jsonb(player_id) then 'null'::jsonb else value end) from jsonb_each(t.roster)),
  version=version+1,updated_at=now()
 where owner_id=auth.uid() and affected ? t.id::text;
 delete from public.scout_players where owner_id=auth.uid() and id=player_id;
end $$;
revoke all on function public.delete_scout_player(uuid,integer,jsonb) from public,anon;
grant execute on function public.delete_scout_player(uuid,integer,jsonb) to authenticated;

-- 030 already handles null seats correctly. Keep its room version, host and lobby checks.
alter function public.import_scouting(uuid,text,text,uuid,uuid,integer) rename to apply_scouting_snapshot;
revoke all on function public.apply_scouting_snapshot(uuid,text,text,uuid,uuid,integer) from public,anon,authenticated,service_role;
create function public.import_scouting(room_id uuid,target_team text,target_role text,player_id uuid,team_id uuid,
 expected_version integer,expected_team_version integer default null) returns jsonb
language plpgsql security definer set search_path=public as $$
declare t public.scout_teams; n integer;
begin
 if team_id is not null then
  perform public.lock_scout_library();
  select * into t from public.scout_teams where id=team_id and owner_id=auth.uid();
  if not found then raise exception 'Team not found in your library'; end if;
  select count(value) into n from jsonb_each_text(t.roster);
  if n=0 then raise exception 'No players added yet'; end if;
  if expected_team_version is null and n<5 then raise exception 'Reload Draftroom to import partial teams';end if;
  if expected_team_version is not null and expected_team_version<>t.version then raise exception 'Conflict: reopen the team selector'; end if;
 end if;
 return public.apply_scouting_snapshot(room_id,target_team,target_role,player_id,team_id,expected_version);
end $$;
revoke all on function public.import_scouting(uuid,text,text,uuid,uuid,integer,integer) from public,anon;
grant execute on function public.import_scouting(uuid,text,text,uuid,uuid,integer,integer) to authenticated;
notify pgrst,'reload schema';
commit;
