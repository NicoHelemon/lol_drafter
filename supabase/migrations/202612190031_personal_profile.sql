begin;

alter table public.user_profiles
  add column main_role text check (main_role in ('Top','Jungle','Mid','ADC','Support')),
  add column rank text check (public.valid_scout_rank(rank));

-- Keep the three-argument RPC intact for clients already open during deployment.
-- Its row lock, version check, pool validation and onboarding update are shared.
create function public.save_my_player_profile(new_name text, new_pools jsonb, expected_version integer,
  new_main_role text, new_rank text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare p public.user_profiles;
begin
  if new_main_role not in ('Top','Jungle','Mid','ADC','Support') then
    raise exception 'Invalid main role';
  end if;
  if not public.valid_scout_rank(new_rank) then raise exception 'Invalid rank'; end if;
  perform public.save_my_profile(new_name,new_pools,expected_version);
  update public.user_profiles set main_role=new_main_role, rank=new_rank
    where user_id=auth.uid() returning * into strict p;
  return to_jsonb(p);
end $$;

-- Save a single pool without finishing onboarding or overwriting any other field.
create function public.save_my_role_pool(target_role text, new_pool jsonb, expected_version integer)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare p public.user_profiles;
begin
  if not public.is_registered_account() then raise exception 'Sign in with a verified email'; end if;
  if target_role is null or target_role not in ('Top','Jungle','Mid','ADC','Support')
    or jsonb_typeof(new_pool) is distinct from 'array' then raise exception 'Invalid personal role pool'; end if;
  perform public.validate_role_pool(new_pool);
  update public.user_profiles set role_pools=jsonb_set(role_pools,array[target_role],new_pool),
    version=version+1,updated_at=now()
    where user_id=auth.uid() and version=expected_version returning * into p;
  if not found then raise exception 'Conflict: profile updated. Reload your profile and try again.'; end if;
  return to_jsonb(p);
end $$;

revoke all on function public.save_my_player_profile(text,jsonb,integer,text,text),
  public.save_my_role_pool(text,jsonb,integer) from public,anon,authenticated;
grant execute on function public.save_my_player_profile(text,jsonb,integer,text,text),
  public.save_my_role_pool(text,jsonb,integer) to authenticated;

-- Snapshot only the entering user's rank. Never fetch a profile by a client-supplied ID.
-- Preserve the snapshot on subsequent state writes, including those by older clients.
create function public.snapshot_room_rank() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  prior jsonb := '[]';
  item jsonb;
  previous jsonb;
  badge text;
  members jsonb := '[]';
begin
  if tg_op='UPDATE' then
    prior := old.state->'players';
    if prior = new.state->'players' then return new; end if;
  end if;
  for item in select value from jsonb_array_elements(new.state->'players') loop
    select value into previous from jsonb_array_elements(prior) where value->>'id'=item->>'id';
    badge := previous->>'rank';
    if previous is null and item->>'id'=auth.uid()::text and public.is_registered_account() then
      select rank into badge from public.user_profiles where user_id=auth.uid();
    end if;
    item := item - 'rank';
    if badge is not null and public.valid_scout_rank(badge) then
      item := item || jsonb_build_object('rank',badge);
    end if;
    members := members || jsonb_build_array(item);
  end loop;
  new.state := jsonb_set(new.state,'{players}',members);
  return new;
end $$;
revoke all on function public.snapshot_room_rank() from public,anon,authenticated;
create trigger snapshot_room_rank before insert or update of state on public.rooms
  for each row execute function public.snapshot_room_rank();

commit;
