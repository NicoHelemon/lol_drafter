-- One shared update for a deliberate candidate addition and its permitted pick.
begin;
create function public.add_role_candidate(room_id uuid,team text,role text,champion_id text,expected_version integer) returns jsonb
language plpgsql security definer set search_path=public as $$
declare r public.rooms;s jsonb;owner jsonb;pool jsonb;pools jsonb;selected text;
 seat_team text=team;seat_role text=role;may_pick boolean;st jsonb;base jsonb;
 idx integer;hist jsonb;choices jsonb;log jsonb;
begin
 perform public.assert_room_editor(room_id);
 select * into r from public.rooms where id=room_id for update;
 if not found or not public.is_room_member(room_id) then raise exception 'Access denied';end if;
 if r.version is distinct from expected_version then raise exception 'Conflict: room updated. Please try again.';end if;
 if seat_team is null or seat_team not in ('ally','enemy') or seat_role is null or seat_role not in ('Top','Jungle','Mid','ADC','Support') then raise exception 'Invalid candidate seat';end if;
 if champion_id is null or champion_id !~ '^[0-9]{1,5}$' then raise exception 'Invalid champion';end if;
 s=r.state;
 if seat_team='ally' then select p into owner from jsonb_array_elements(s->'players') p where p->>'role'=seat_role;end if;
 pool=coalesce(owner->'pool',s->'rolePools'->seat_team->seat_role,'[]'::jsonb);
 if pool ? champion_id then return to_jsonb(r);end if;
 pool=pool||jsonb_build_array(champion_id);perform public.validate_role_pool(pool);
 if owner is not null then
  select jsonb_set(s,'{players}',jsonb_agg(case when p->>'id'=owner->>'id' then jsonb_set(p,'{pool}',pool) else p end order by pos)) into s
   from jsonb_array_elements(s->'players') with ordinality x(p,pos);
 else
  pools=coalesce(s->'rolePools','{}'::jsonb);pools=jsonb_set(pools,array[seat_team],coalesce(pools->seat_team,'{}'::jsonb));
  s=jsonb_set(s,'{rolePools}',jsonb_set(pools,array[seat_team,seat_role],pool));
 end if;
 select p->>'championId' into selected from jsonb_array_elements(s->'picks'->seat_team) p where p->>'role'=seat_role;
 may_pick=s->>'phase'='live' and (r.host_id=auth.uid() or owner is null or owner->>'id'=auth.uid()::text)
  and not exists(select 1 from jsonb_array_elements((s->'picks'->'ally')||(s->'picks'->'enemy')) p where p->>'championId'=champion_id)
  and not ((s->'bans'->'ally') ? champion_id or (s->'bans'->'enemy') ? champion_id);
 -- Candidate edits stay available while a trade is pending, without changing it.
 if seat_team='ally' and (exists(select 1 from public.pick_swap_requests q where q.room_id=r.id and q.expires_at>clock_timestamp() and seat_role in (q.from_role,q.to_role))
  or exists(select 1 from public.role_swap_requests q where q.room_id=r.id and q.expires_at>clock_timestamp() and seat_role in (q.from_role,q.to_role))) then may_pick=false;end if;
 idx=coalesce((s->>'draftStep')::integer,0);hist=coalesce(s->'draftHistory','[]'::jsonb);
 if s ? 'draftMode' and not coalesce((s->>'openDraft')::boolean,false) then
  st=public.draft_stages(s->>'draftMode')->idx;
  base=coalesce(hist->(idx-1),'{"picks":{"ally":[],"enemy":[]}}'::jsonb);
  may_pick=may_pick and coalesce(st->>'kind'='pick'
   and seat_team=case when s->>'side'=st->>'side' then 'ally' else 'enemy' end
   and not coalesce((base->'picks'->seat_team) ? selected,false)
   and (selected is not null or jsonb_array_length(s->'picks'->seat_team)<jsonb_array_length(base->'picks'->seat_team)+(st->>'count')::integer),false);
 end if;
 if may_pick then
  select coalesce(jsonb_agg(p order by pos),'[]'::jsonb) into choices from jsonb_array_elements(s->'picks'->seat_team) with ordinality x(p,pos) where p->>'role'<>seat_role;
  s=jsonb_set(s,array['picks',seat_team],choices||jsonb_build_array(jsonb_build_object('championId',champion_id,'role',seat_role)));
  select jsonb_agg(p order by pos) into log from jsonb_array_elements(jsonb_build_array(
   case when seat_team='ally' then 'Ally team' else 'Enemy team' end||' · '||champion_id||' → '||case when seat_role='ADC' then 'Bottom' else seat_role end
  )||coalesce(s->'history','[]')) with ordinality x(p,pos) where pos<=25;
  s=jsonb_set(s,'{history}',log);
  if st->>'kind'='pick' and jsonb_array_length(s->'picks'->seat_team)=jsonb_array_length(base->'picks'->seat_team)+(st->>'count')::integer then
   s=jsonb_set(jsonb_set(s,'{draftStep}',to_jsonb(idx+1)),'{draftHistory}',hist||jsonb_build_array(public.draft_checkpoint(s)));
  end if;
 end if;
 perform public.validate_draft(s);
 update public.rooms set state=s,version=version+1 where id=r.id returning * into r;
 return to_jsonb(r);
end $$;
revoke all on function public.add_role_candidate(uuid,text,text,text,integer) from public,anon;
grant execute on function public.add_role_candidate(uuid,text,text,text,integer) to authenticated;
notify pgrst,'reload schema';
commit;
