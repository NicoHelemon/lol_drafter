-- Lobby presets keep their mode throughout a draft. Room preparation survives returning to the lobby.
begin;
create or replace function public.guard_guided_draft() returns trigger language plpgsql security definer set search_path=public as $$
declare s jsonb;prev jsonb;stages jsonb;st jsonb;idx integer;oldidx integer;hist jsonb;oldhist jsonb;base jsonb;currentcp jsonb;team text;active_team text;extra integer;i integer;oldst jsonb;
begin
 s=new.state;
 if coalesce(s->>'draftMode','') not in ('ranked','tournament') then raise exception 'Choose ranked or tournament draft';end if;
 if s?'openDraft' and jsonb_typeof(s->'openDraft')<>'boolean' then raise exception 'Invalid open draft mode';end if;
 stages=public.draft_stages(s->>'draftMode');
 if s?'draftStep' and (jsonb_typeof(s->'draftStep')<>'number' or (s->>'draftStep')::numeric<>trunc((s->>'draftStep')::numeric)) then raise exception 'Invalid draft step';end if;
 idx=coalesce((s->>'draftStep')::integer,0);hist=coalesce(s->'draftHistory','[]'::jsonb);
 if jsonb_typeof(hist)<>'array' then raise exception 'Invalid draft history';end if;
 if idx<0 or idx>jsonb_array_length(stages) or jsonb_array_length(hist)<>idx then raise exception 'Invalid draft progression';end if;
 if coalesce((s->>'openDraft')::boolean,false) and (idx<>0 or hist<>'[]') then raise exception 'Invalid open draft progression';end if;
 if s->>'phase'='setup' then
  if idx<>0 or hist<>'[]' or s->'picks'->'ally'<>'[]' or s->'picks'->'enemy'<>'[]' or s->'bans'<>jsonb_build_object('ally','[null,null,null,null,null]'::jsonb,'enemy','[null,null,null,null,null]'::jsonb) then raise exception 'Picks and bans start in the draft';end if;
 end if;
 if tg_op='INSERT' then
  if s->>'phase'<>'setup' then raise exception 'Create a lobby first';end if;
  return new;
 end if;
 prev=old.state;
 if (s->'draftMode' is distinct from prev->'draftMode' or coalesce(s->'openDraft','false') is distinct from coalesce(prev->'openDraft','false')) and (prev->>'phase'<>'setup' or s->>'phase'<>'setup' or auth.uid() is distinct from old.host_id) then raise exception 'Only the host can change draft mode in the lobby';end if;
 if prev->>'phase'='setup' then
  if s->>'phase'='live' and (idx<>0 or hist<>'[]' or public.draft_checkpoint(s) is distinct from public.draft_checkpoint(prev)) then raise exception 'Start at the first draft step';end if;
  return new;
 end if;
 if s->'side' is distinct from prev->'side' then raise exception 'Side is locked during the draft';end if;
 if coalesce((s->>'openDraft')::boolean,false) then return new;end if;
 -- Only the host RPC can set this private, transaction-scoped restoration ticket.
 if exists(select 1 from public.draft_timelines h where h.room_id=new.id and h.restoring) then return new;end if;
 oldidx=coalesce((prev->>'draftStep')::integer,0);oldhist=coalesce(prev->'draftHistory','[]');currentcp=public.draft_checkpoint(s);
 if idx=oldidx then
  if hist is distinct from oldhist then raise exception 'Confirmed draft history is locked';end if;
 elsif idx=oldidx+1 then
  -- Validate the choice against the OLD turn before it becomes a locked checkpoint.
  -- Otherwise a forged next-step payload could silently add picks from later turns.
  perform public.validate_guided_choices(s,oldidx,oldhist);
  oldst=stages->oldidx;
  if oldst is null then raise exception 'Draft is already complete';end if;
  if auth.uid() is distinct from old.host_id and currentcp=public.draft_checkpoint(prev) then raise exception 'Only the host can skip a ban';end if;
  active_team=case when prev->>'side'=oldst->>'side' then 'ally' else 'enemy' end;
  base=coalesce(oldhist->(oldidx-1),'{"picks":{"ally":[],"enemy":[]},"bans":{"ally":[null,null,null,null,null],"enemy":[null,null,null,null,null]}}');
  if oldst->>'kind'='pick' and jsonb_array_length(s->'picks'->active_team)<>jsonb_array_length(base->'picks'->active_team)+(oldst->>'count')::integer then raise exception 'Complete the current draft step first';end if;
  if hist is distinct from oldhist||jsonb_build_array(currentcp) then raise exception 'Invalid draft completion';end if;
 elsif idx=oldidx-1 and oldidx>0 then
  if auth.uid() is distinct from old.host_id or hist is distinct from (oldhist-(oldidx-1)) or currentcp is distinct from oldhist->(oldidx-1) then raise exception 'Invalid previous draft step';end if;
 else raise exception 'Advance one draft step at a time';end if;
 perform public.validate_guided_choices(s,idx,hist);
 return new;
end $$;
create or replace function public.control_draft(room_id uuid,expected_version integer,action text) returns jsonb
language plpgsql security definer set search_path=public as $$
declare r public.rooms;h public.draft_timelines;s jsonb;pos jsonb;log jsonb;
begin
 select * into r from public.rooms where id=room_id for update;
 if not found or not public.is_room_member(room_id) then raise exception 'Access denied';end if;
 if r.host_id is distinct from auth.uid() then raise exception 'Only the host can control draft history';end if;
 if r.version is distinct from expected_version then raise exception 'Conflict: room updated. Please try again.';end if;
 if r.state->>'phase'<>'live' then raise exception 'Start the draft first';end if;
 if action is null or action not in ('undo','redo','clear','lobby') then raise exception 'Invalid draft control';end if;
 select * into h from public.draft_timelines where draft_timelines.room_id=r.id for update;s=r.state;
 if action='lobby' then
  s=s||'{"phase":"setup","picks":{"ally":[],"enemy":[]},"bans":{"ally":[null,null,null,null,null],"enemy":[null,null,null,null,null]},"draftStep":0,"draftHistory":[]}'::jsonb;
  h.undo='[]';h.redo='[]';
 elsif action='clear' then
  pos=public.draft_position(s);s=s||'{"picks":{"ally":[],"enemy":[]},"bans":{"ally":[null,null,null,null,null],"enemy":[null,null,null,null,null]},"draftStep":0,"draftHistory":[]}'::jsonb;
  if public.draft_position(s) is distinct from pos then h.undo=public.draft_stack_push(h.undo,pos);h.redo='[]';end if;
 elsif action='undo' then
  if jsonb_array_length(h.undo)=0 then raise exception 'Nothing to undo';end if;
  pos=h.undo->-1;h.undo=h.undo-(jsonb_array_length(h.undo)-1);h.redo=public.draft_stack_push(h.redo,public.draft_position(s));s=s||pos;
 else
  if jsonb_array_length(h.redo)=0 then raise exception 'Nothing to redo';end if;
  pos=h.redo->-1;h.redo=h.redo-(jsonb_array_length(h.redo)-1);h.undo=public.draft_stack_push(h.undo,public.draft_position(s));s=s||pos;
 end if;
 select jsonb_agg(item order by ord) into log from jsonb_array_elements(jsonb_build_array(case action when 'lobby' then 'Returned to lobby' when 'clear' then 'Draft cleared' when 'undo' then 'Undo' else 'Redo' end)||(s->'history')) with ordinality x(item,ord) where ord<=25;
 s=jsonb_set(s,'{history}',log);perform public.validate_draft(s);
 delete from public.role_swap_requests where role_swap_requests.room_id=r.id;delete from public.pick_swap_requests where pick_swap_requests.room_id=r.id;
 update public.draft_timelines set undo=h.undo,redo=h.redo,restoring=true where draft_timelines.room_id=r.id;
 update public.rooms set state=s,version=version+1 where id=r.id returning * into r;
 update public.draft_timelines set restoring=false where draft_timelines.room_id=r.id;
 return to_jsonb(r);
end $$;
create or replace function public.guard_room_lineups() returns trigger language plpgsql security definer set search_path=public as $$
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
 return new;
end $$;
create or replace function public.import_draft_screenshot(room_id uuid,expected_version integer,additions jsonb) returns jsonb
language plpgsql security definer set search_path=public as $$
declare r public.rooms;h public.draft_timelines;s jsonb;base jsonb;item jsonb;team text;role text;champ text;slot integer;n integer=0;
begin
 select * into r from public.rooms where id=room_id for update;
 if not found or not public.is_room_member(room_id) then raise exception 'Access denied';end if;
 if r.host_id is distinct from auth.uid() then raise exception 'Only the host can import screenshots';end if;
 if r.version is distinct from expected_version then raise exception 'Conflict: room updated. Review the screenshot again.';end if;
 if r.state->>'phase'<>'live' then raise exception 'Start the draft before importing a screenshot';end if;
 if not coalesce((r.state->>'openDraft')::boolean,false) then raise exception 'Screenshot import is only available in Open draft';end if;
 if additions is null or jsonb_typeof(additions) is distinct from 'object' or octet_length(additions::text)>10000 then raise exception 'Invalid screenshot additions';end if;
 if jsonb_typeof(additions->'picks') is distinct from 'object' or jsonb_typeof(additions->'bans') is distinct from 'object' then raise exception 'Invalid screenshot additions';end if;
 base=r.state;s=base;
 foreach team in array array['ally','enemy'] loop
  if jsonb_typeof(additions->'picks'->team) is distinct from 'array' or jsonb_array_length(additions->'picks'->team)>5
   or jsonb_typeof(additions->'bans'->team) is distinct from 'array' or jsonb_array_length(additions->'bans'->team)>5 then raise exception 'Invalid screenshot additions';end if;
  for item in select value from jsonb_array_elements(additions->'picks'->team) loop
   role=item->>'role';champ=item->>'championId';
   if jsonb_typeof(item) is distinct from 'object' or coalesce(role,'') not in ('Top','Jungle','Mid','ADC','Support') or jsonb_typeof(item->'championId') is distinct from 'string' or champ!~'^[0-9]{1,5}$' then raise exception 'Invalid screenshot pick';end if;
   if exists(select 1 from jsonb_array_elements(s->'picks'->team) p where p->>'role'=role) then
    if exists(select 1 from jsonb_array_elements(s->'picks'->team) p where p->>'role'=role and p->>'championId'=champ) then continue;end if;
    raise exception 'An existing role cannot be overwritten';
   end if;
   s=jsonb_set(s,array['picks',team],(s->'picks'->team)||jsonb_build_array(jsonb_build_object('role',role,'championId',champ)));n=n+1;
  end loop;
  for item in select value from jsonb_array_elements(additions->'bans'->team) loop
   if jsonb_typeof(item) is distinct from 'object' or jsonb_typeof(item->'slot') is distinct from 'number' or (item->>'slot')::numeric<>trunc((item->>'slot')::numeric) or (item->>'slot')::numeric not between 0 and 4
    or jsonb_typeof(item->'championId') is distinct from 'string' or coalesce(item->>'championId','')!~'^[0-9]{1,5}$' then raise exception 'Invalid screenshot ban';end if;
   slot=(item->>'slot')::integer;champ=item->>'championId';
   if s->'bans'->team->slot<>'null'::jsonb then
    if s->'bans'->team->>slot=champ then continue;end if;raise exception 'An existing ban cannot be overwritten';
   end if;
   s=jsonb_set(s,array['bans',team,slot::text],to_jsonb(champ));n=n+1;
  end loop;
 end loop;
 if n=0 then raise exception 'No new picks or bans to import';end if;
 select jsonb_agg(value order by ord) into item from jsonb_array_elements(jsonb_build_array('Screenshot imported')||coalesce(s->'history','[]')) with ordinality x(value,ord) where ord<=25;
 s=jsonb_set(s,'{history}',item);perform public.validate_draft(s);
 select * into h from public.draft_timelines where draft_timelines.room_id=r.id for update;
 h.undo=public.draft_stack_push(h.undo,public.draft_position(base));h.redo='[]';
 update public.draft_timelines set undo=h.undo,redo=h.redo,restoring=true where draft_timelines.room_id=r.id;
 delete from public.role_swap_requests q where q.room_id=r.id;delete from public.pick_swap_requests q where q.room_id=r.id;
 update public.rooms set state=s,version=version+1 where id=r.id returning * into r;
 update public.draft_timelines set restoring=false where draft_timelines.room_id=r.id;
 return to_jsonb(r);
end $$;
create function public.set_lobby_mode(room_id uuid,expected_version integer,mode text) returns jsonb
language plpgsql security definer set search_path=public as $$
declare r public.rooms;s jsonb;
begin
 select * into r from public.rooms where id=room_id for update;
 if not found or not public.is_room_member(room_id) or r.host_id is distinct from auth.uid() then raise exception 'Only the host can choose the draft mode';end if;
 if r.version is distinct from expected_version then raise exception 'Conflict: room updated. Please try again.';end if;
 if r.state->>'phase'<>'setup' then raise exception 'Change draft mode in the lobby';end if;
 if mode is null or mode not in ('ranked','tournament','open') then raise exception 'Invalid draft mode';end if;
 s=r.state||jsonb_build_object('draftMode',case when mode='open' then 'tournament' else mode end,'openDraft',mode='open','draftStep',0,'draftHistory','[]'::jsonb);
 perform public.validate_draft(s);update public.rooms set state=s,version=version+1 where id=r.id returning * into r;return to_jsonb(r);
end $$;
revoke all on function public.set_lobby_mode(uuid,integer,text) from public,anon;
grant execute on function public.set_lobby_mode(uuid,integer,text) to authenticated;
notify pgrst,'reload schema';
commit;
