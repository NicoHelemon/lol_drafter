-- Pending offers are server-owned Room metadata, outside the editable state.
-- One row lock serializes proposals, answers, manual actions and Undo.
begin;
alter table public.rooms add column suggested_swaps jsonb not null default '[]';
alter table public.draft_timelines add column approved_picks jsonb;

create function public.invalidate_suggested_swaps() returns trigger
language plpgsql set search_path=public as $$
begin
 if new.state is distinct from old.state or new.host_id is distinct from old.host_id then
  new.suggested_swaps='[]';
 end if;
 return new;
end $$;
create trigger invalidate_suggested_swaps before update of state,host_id on public.rooms
 for each row execute function public.invalidate_suggested_swaps();

-- Manual consent requests cannot reserve the same seat twice.
create function public.check_swap_reservation() returns trigger
language plpgsql security definer set search_path=public as $$
begin
 if exists(select 1 from public.rooms r, jsonb_array_elements(r.suggested_swaps) q,
    jsonb_array_elements(q->'moves') m
    where r.id=new.room_id and (q->>'expires_at')::timestamptz>clock_timestamp()
    and m#>>'{current,role}' in (new.from_role,new.to_role)) then
  raise exception 'A swap is already pending';
 end if;
 return new;
end $$;
create trigger check_swap_reservation before insert on public.pick_swap_requests
 for each row execute function public.check_swap_reservation();
create trigger check_swap_reservation before insert on public.role_swap_requests
 for each row execute function public.check_swap_reservation();

-- Keep the original 021 ownership guard, allowing only the exact result
-- authorized inside the locked transaction. Clients cannot write draft_timelines.
create or replace function public.guard_pick_ownership() returns trigger language plpgsql security definer set search_path=public as $$
declare p jsonb;before_champion text;after_champion text;
begin
 if old.host_id=auth.uid() then return new;end if;
 if exists(select 1 from public.draft_timelines h where h.room_id=old.id and h.restoring and h.approved_picks=new.state->'picks') then return new;end if;
 -- guard_live_roles validates these transitions, including consent and exact pick preservation.
 if old.state->>'phase'='live' and public.draft_assignments(old.state) is distinct from public.draft_assignments(new.state) then return new;end if;
 for p in select value from jsonb_array_elements(old.state->'players') loop
  if p->>'role' is null or p->>'id'=auth.uid()::text then continue;end if;
  select x->>'championId' into before_champion from jsonb_array_elements(old.state->'picks'->'ally') x where x->>'role'=p->>'role';
  select x->>'championId' into after_champion from jsonb_array_elements(new.state->'picks'->'ally') x where x->>'role'=p->>'role';
  if before_champion is not distinct from after_champion then continue;end if;
  if exists(select 1 from public.pick_swap_requests q where q.room_id=old.id and q.from_accepted and q.to_accepted and q.expires_at>clock_timestamp()
   and exists(select 1 from jsonb_array_elements(old.state->'players') m where m->>'id'=q.from_player_id::text and m->>'role'=q.from_role)
   and exists(select 1 from jsonb_array_elements(old.state->'players') m where m->>'id'=q.to_player_id::text and m->>'role'=q.to_role)
   and (select x->>'championId' from jsonb_array_elements(old.state->'picks'->'ally') x where x->>'role'=q.from_role) is not distinct from q.from_champion_id
   and (select x->>'championId' from jsonb_array_elements(old.state->'picks'->'ally') x where x->>'role'=q.to_role) is not distinct from q.to_champion_id
   and ((p->>'role'=q.from_role and after_champion is not distinct from q.to_champion_id) or (p->>'role'=q.to_role and after_champion is not distinct from q.from_champion_id))) then continue;end if;
  raise exception 'Only the role owner or host can change this selection';
 end loop;return new;
end $$;

create or replace function public.guard_pick_transfers() returns trigger language plpgsql set search_path=public as $$
declare p jsonb; target_role text; source_owner text; target_owner text; old_target text;
begin
 if old.state->>'phase'<>'live' then return new;end if;
 -- Only private timeline operations can restore the whole approved permutation.
 if exists(select 1 from public.draft_timelines h where h.room_id=old.id and h.restoring
  and (h.approved_picks=new.state->'picks' or (h.approved_picks is null and old.host_id=auth.uid()))) then return new;end if;
 for p in select value from jsonb_array_elements(old.state->'picks'->'ally') loop
  select x->>'role' into target_role from jsonb_array_elements(new.state->'picks'->'ally') x where x->>'championId'=p->>'championId';
  if target_role is null or target_role=p->>'role' then continue;end if;
  select x->>'id' into source_owner from jsonb_array_elements(old.state->'players') x where x->>'role'=p->>'role';
  select x->>'id' into target_owner from jsonb_array_elements(old.state->'players') x where x->>'role'=target_role;
  if source_owner is null or target_owner is null then continue;end if;
  -- A consent-checked role exchange carries the same owner's selection.
  if exists(select 1 from jsonb_array_elements(new.state->'players') x where x->>'id'=source_owner and x->>'role'=target_role) then continue;end if;
  select x->>'championId' into old_target from jsonb_array_elements(old.state->'picks'->'ally') x where x->>'role'=target_role;
  if not exists(select 1 from public.pick_swap_requests q where q.room_id=old.id
    and q.from_accepted and q.to_accepted and q.expires_at>clock_timestamp()
    and ((q.from_role=p->>'role' and q.to_role=target_role and q.from_player_id::text=source_owner
       and q.to_player_id::text=target_owner and q.from_champion_id=p->>'championId' and q.to_champion_id is not distinct from old_target)
     or (q.to_role=p->>'role' and q.from_role=target_role and q.to_player_id::text=source_owner
       and q.from_player_id::text=target_owner and q.to_champion_id=p->>'championId' and q.from_champion_id is not distinct from old_target))) then
   raise exception 'Selected champion transfers between players require consent';
  end if;
 end loop;
 return new;
end $$;

-- Return distinct human owners. Recheck the actual, current picks, roles and
-- effective pools on creation and again before applying a unanimous offer.
create function public.swap_holders(r public.rooms, offer jsonb) returns jsonb
language plpgsql set search_path=public as $$
declare
 side_name text=offer->>'team'; moves jsonb=offer->'moves'; m jsonb; seat text;
 src text; dest text; pool jsonb; owner jsonb; holders jsonb='[]';
 seats text[]='{}'; old_ids text[]='{}'; new_ids text[]='{}'; s jsonb=r.state;
begin
 if (s->>'phase'='live' and side_name in ('ally','enemy') and jsonb_typeof(moves)='array'
   and jsonb_array_length(moves) between 2 and 5) is not true then raise exception 'Invalid swap'; end if;
 for m in select value from jsonb_array_elements(moves) loop
  seat=m#>>'{current,role}';src=m#>>'{current,championId}';dest=m#>>'{proposed,championId}';
  if (seat in ('Top','Jungle','Mid','ADC','Support') and seat=m#>>'{proposed,role}'
      and src<>dest and jsonb_typeof(m#>'{proposed,championId}')='string'
      and not seat=any(seats) and not dest=any(new_ids)
      and exists(select 1 from jsonb_array_elements(s->'picks'->side_name) p where p=m->'current')) is not true
   then raise exception 'Invalid swap or changed champion'; end if;
  seats=array_append(seats,seat);old_ids=array_append(old_ids,src);new_ids=array_append(new_ids,dest);
  select p into owner from jsonb_array_elements(s->'players') p where side_name='ally' and p->>'role'=seat;
  if owner is not null and not holders ? (owner->>'id') then holders=holders||jsonb_build_array(owner->>'id');end if;
  if side_name='enemy' and s->>'draftMode'='ranked' and not coalesce((s->>'openDraft')::boolean,false) then
   pool=s->'rankedEnemyPools'->seat;
  else
   pool=coalesce(owner->'pool',s->'rolePools'->side_name->seat);
  end if;
  if not coalesce(pool ? dest,false) and not exists(
    select 1 from public.statistics_role_catalogues c, jsonb_array_elements(c.catalogue->'entries') e
    where c.snapshot_id=s#>>'{dataset,snapshotId}' and e->>'championId'=dest and e->>'role'=seat
    and (e->>'games')::numeric>=5000 and (e->>'lanePercent')::numeric>=5)
   then raise exception 'Ineligible swap destination'; end if;
 end loop;
 if not old_ids @> new_ids then raise exception 'Only selected champions can swap'; end if;
 if side_name='ally' and (exists(select 1 from public.pick_swap_requests q where q.room_id=r.id
    and q.expires_at>clock_timestamp() and (q.from_role=any(seats) or q.to_role=any(seats)))
   or exists(select 1 from public.role_swap_requests q where q.room_id=r.id
    and q.expires_at>clock_timestamp() and (q.from_role=any(seats) or q.to_role=any(seats))))
  then raise exception 'A swap is already pending';end if;
 return holders;
end $$;

create function public.commit_suggested_swap(r public.rooms, q jsonb) returns jsonb
language plpgsql set search_path=public as $$
declare
 side_name text=q->>'team'; next_picks jsonb; s jsonb=r.state; log jsonb;
begin
 if not exists(select 1 from jsonb_array_elements(s->'players') p where p->>'id'=q->>'author'
      and (p->>'role' is not null or p->>'id'=r.host_id::text))
    or public.swap_holders(r,q) is distinct from q->'required'
    or not (q->'accepted' @> (q->'required')) then raise exception 'Invalid consent';end if;
 select jsonb_agg(case when m is null then p else jsonb_set(p,'{role}',m#>'{proposed,role}') end order by ord)
 into next_picks from jsonb_array_elements(s->'picks'->side_name) with ordinality as picks(p,ord)
 left join jsonb_array_elements(q->'moves') m on m#>>'{proposed,championId}'=p->>'championId';
 s=jsonb_set(s,array['picks',side_name],next_picks);
 select jsonb_agg(item order by ord) into log from jsonb_array_elements(
  jsonb_build_array(case when side_name='ally' then 'Allied champions swapped' else 'Enemy champions swapped' end)
  ||coalesce(s->'history','[]')) with ordinality as entries(item,ord) where ord<=25;
 s=jsonb_set(s,'{history}',log);
 perform public.validate_draft(s);
 if public.draft_checkpoint(s) is distinct from public.draft_checkpoint(r.state) then raise exception 'Draft changed';end if;
 if not coalesce((s->>'openDraft')::boolean,false) then
  perform public.validate_guided_choices(s,coalesce((s->>'draftStep')::int,0),coalesce(s->'draftHistory','[]'));
 end if;
 update public.draft_timelines h set undo=public.draft_stack_push(h.undo,public.draft_position(r.state)),
  redo='[]',restoring=true,approved_picks=s->'picks' where h.room_id=r.id;
 if not found then raise exception 'Missing draft history';end if;
 if (q->>'expires_at')::timestamptz<=clock_timestamp() then raise exception 'Swap request expired';end if;
 update public.rooms set state=s,version=version+1 where id=r.id returning * into r;
 update public.draft_timelines h set restoring=false,approved_picks=null where h.room_id=r.id;
 return to_jsonb(r);
end $$;

create function public.propose_suggested_swap(room_id uuid,expected_version int,offer jsonb) returns jsonb
language plpgsql security definer set search_path=public as $$
declare r public.rooms; voters jsonb; yes jsonb='[]'; active jsonb; q jsonb; actor text=auth.uid()::text;
begin
 select * into r from public.rooms where id=room_id for update;
 perform public.assert_room_editor(room_id);
 if expected_version is distinct from r.version then raise exception 'Conflict: room updated';end if;
 -- Scores are display estimates only. Never use client scores or identities to grant a move.
 if (octet_length(offer::text)<4096 and jsonb_typeof(offer->'before')='number'
  and jsonb_typeof(offer->'after')='number' and jsonb_typeof(offer->'projected')='boolean'
  and abs((offer->>'after')::numeric)<10000 and abs((offer->>'before')::numeric)<10000
  and ((offer->>'after')::numeric-(offer->>'before')::numeric)*case when offer->>'team'='ally' then 1 else -1 end>=0.0005)
  is not true then raise exception 'Invalid swap estimate';end if;
 voters=public.swap_holders(r,offer);
 select coalesce(jsonb_agg(x),'[]') into active from jsonb_array_elements(r.suggested_swaps) x
  where (x->>'expires_at')::timestamptz>clock_timestamp();
 if exists(select 1 from jsonb_array_elements(active) a,jsonb_array_elements(a->'moves') m,
  jsonb_array_elements(offer->'moves') n where a->>'team'=offer->>'team' and m->'current'=n->'current')
  then raise exception 'A swap is already pending';end if;
 if voters ? actor then yes=jsonb_build_array(actor);end if;
 q=jsonb_build_object('team',offer->'team','moves',offer->'moves','before',offer->'before','after',offer->'after',
  'projected',offer->'projected','id',gen_random_uuid(),'author',actor,'required',voters,'accepted',yes,
  'expires_at',clock_timestamp()+interval '5 seconds');
 if yes @> voters then return public.commit_suggested_swap(r,q);end if;
 update public.rooms set suggested_swaps=active||jsonb_build_array(q),version=version+1 where id=r.id returning * into r;
 return to_jsonb(r);
end $$;

-- No expected_version on answers. Simultaneous acceptances for the same
-- immutable ID must survive each other's progress updates.
create function public.respond_suggested_swap(room_id uuid,request_id uuid,accept boolean) returns jsonb
language plpgsql security definer set search_path=public as $$
declare r public.rooms; q jsonb; remaining jsonb; actor text=auth.uid()::text;
begin
 select * into r from public.rooms where id=room_id for update;
 perform public.assert_room_editor(room_id);
 select x into q from jsonb_array_elements(r.suggested_swaps) x where x->>'id'=request_id::text;
 if q is null or (q->>'expires_at')::timestamptz<=clock_timestamp() then raise exception 'Swap request expired';end if;
 if accept is null or not (q->'required' ? actor or (not accept and q->>'author'=actor))
  then raise exception 'Only affected players can respond';end if;
 select coalesce(jsonb_agg(x),'[]') into remaining from jsonb_array_elements(r.suggested_swaps) x
  where x->>'id'<>request_id::text and (x->>'expires_at')::timestamptz>clock_timestamp();
 if accept then
  if q->'accepted' ? actor then return to_jsonb(r);end if;
  q=jsonb_set(q,'{accepted}',(q->'accepted')||jsonb_build_array(actor));
  if q->'accepted' @> (q->'required') then return public.commit_suggested_swap(r,q);end if;
  remaining=remaining||jsonb_build_array(q);
 end if;
 update public.rooms set suggested_swaps=remaining,version=version+1 where id=r.id returning * into r;
 return to_jsonb(r);
end $$;
revoke all on function public.invalidate_suggested_swaps(), public.check_swap_reservation(),
 public.swap_holders(public.rooms,jsonb),public.commit_suggested_swap(public.rooms,jsonb),
 public.propose_suggested_swap(uuid,int,jsonb),public.respond_suggested_swap(uuid,uuid,boolean) from public,anon,authenticated;
grant execute on function public.propose_suggested_swap(uuid,int,jsonb),public.respond_suggested_swap(uuid,uuid,boolean) to authenticated;
notify pgrst,'reload schema';
commit;
