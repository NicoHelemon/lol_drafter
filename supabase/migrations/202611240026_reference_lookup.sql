-- Immutable lookup shared by every participant. The expensive raw JSON scan
-- happens once when publishing a snapshot, never on the click path.
begin;
create table public.statistics_reference_shards (
 snapshot_id text not null references public.statistics_snapshots(id) on delete cascade,
 other_key text not null check(other_key ~ '^[0-9]{1,6}:(Top|Jungle|Mid|ADC|Support)$'),
 pairs jsonb not null check(jsonb_typeof(pairs)='array'),
 primary key(snapshot_id,other_key)
);
alter table public.statistics_reference_shards enable row level security;
create policy read_ready_reference_shards on public.statistics_reference_shards for select to authenticated
 using(exists(select 1 from public.statistics_snapshots s where s.id=snapshot_id and s.ready));
revoke all on public.statistics_reference_shards from public,anon,authenticated;
grant select on public.statistics_reference_shards to authenticated;

create function public.prepare_statistics_reference(target_snapshot text) returns void
language plpgsql security definer set search_path=public set enable_hashagg=off set work_mem='8MB' as $$
begin
 -- Sort/group with bounded working memory: jsonb aggregate transition states
 -- for the whole snapshot must not be retained together in a hash aggregate.
 -- Administrative publication/maintenance only; authenticated clients cannot
 -- populate this index or make a costly rebuild through a public RPC.
 delete from public.statistics_reference_shards where snapshot_id=target_snapshot;
 insert into public.statistics_reference_shards(snapshot_id,other_key,pairs)
 with eligible as materialized (
  select distinct (e->>'championId')||':'||(e->>'role') candidate_key
  from public.statistics_role_catalogues c cross join lateral jsonb_array_elements(c.catalogue->'entries') e
  where c.snapshot_id=target_snapshot and (e->>'lanePercent')::numeric>=5
 ) select target_snapshot,(p->>'otherChampionId')||':'||(p->>'otherRole'),jsonb_agg(p)
 from eligible e join public.statistics_shards s on s.snapshot_id=target_snapshot and s.candidate_key=e.candidate_key
 cross join lateral jsonb_array_elements(s.pairs) p
 group by p->>'otherChampionId',p->>'otherRole';
end $$;
revoke all on function public.prepare_statistics_reference(text) from public,anon,authenticated;

create function public.index_published_statistics() returns trigger
language plpgsql security definer set search_path=public as $$
begin
 if tg_table_name='statistics_snapshots' then
  if new.ready and (tg_op='INSERT' or not old.ready) then perform public.prepare_statistics_reference(new.id);end if;
 elsif exists(select 1 from public.statistics_snapshots where id=new.snapshot_id and ready) then
  -- Also support installing the first role catalogue on an existing snapshot.
  perform public.prepare_statistics_reference(new.snapshot_id);
 end if;
 return new;
end $$;
revoke all on function public.index_published_statistics() from public,anon,authenticated;
create trigger index_ready_reference after insert or update of ready on public.statistics_snapshots
 for each row execute function public.index_published_statistics();
create trigger index_added_reference_catalogue after insert on public.statistics_role_catalogues
 for each row execute function public.index_published_statistics();

do $$declare s record;begin
 for s in select id from public.statistics_snapshots where ready loop
  perform public.prepare_statistics_reference(s.id);
 end loop;
end $$;

create or replace function public.draft_reference_pairs(snapshot_id text,context_picks jsonb) returns jsonb
language plpgsql stable security invoker set search_path=public as $$
begin
 if snapshot_id is null or snapshot_id!~'^[a-f0-9]{64}$' then raise exception 'Invalid snapshot';end if;
 if jsonb_typeof(context_picks) is distinct from 'array' then raise exception 'Invalid reference context';end if;
 if jsonb_array_length(context_picks)>10 or exists(select 1 from jsonb_array_elements(context_picks) p where
  jsonb_typeof(p) is distinct from 'object' or jsonb_typeof(p->'championId') is distinct from 'string' or coalesce(p->>'championId','')!~'^[0-9]{1,6}$'
  or coalesce(p->>'role','') not in ('Top','Jungle','Mid','ADC','Support')) then raise exception 'Invalid reference context';end if;
 if not exists(select 1 from public.statistics_snapshots s where s.id=snapshot_id and s.ready) then raise exception 'Snapshot unavailable';end if;
 return (with targets as (
  select distinct (p->>'championId')||':'||(p->>'role') other_key from jsonb_array_elements(context_picks) p
 ) select coalesce(jsonb_agg(p),'[]'::jsonb) from targets t
 join public.statistics_reference_shards s on s.snapshot_id=draft_reference_pairs.snapshot_id and s.other_key=t.other_key
 cross join lateral jsonb_array_elements(s.pairs) p);
end $$;
notify pgrst,'reload schema';
commit;
