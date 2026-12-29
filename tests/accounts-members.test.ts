import {PGlite} from '@electric-sql/pglite';
import {readFileSync,readdirSync} from 'node:fs';
import {beforeAll,afterAll,beforeEach,afterEach,it,expect} from 'vitest';
import {initialState} from '../src/data/provider';
import {startDraft,advanceDraft,stage} from '../src/domain/progression';
import {emptyPools} from '../src/lib/accounts';
import type {Room,State,AccountProfile,Role} from '../src/domain/types';
const ids=Array.from({length:13},(_,i)=>`00000000-0000-4000-8000-${String(i+1).padStart(12,'0')}`);let db:PGlite;
async function as<T>(uid:string,sql:string,args:unknown[]=[]){await db.exec('savepoint actor');await db.exec(`set role authenticated;set request.jwt.claim.sub='${uid}'`);try{return (await db.query<T>(sql,args)).rows[0];}catch(e){await db.exec('rollback to actor');throw e;}finally{await db.exec('reset role;release actor');}}
async function fails(fn:()=>Promise<unknown>,message:string){await expect(fn()).rejects.toThrow(message);}
const save=async(r:Room,s:State,uid=ids[0])=>(await as<{r:Room}>(uid,'select public.save_room($1,$2,$3::jsonb) r',[r.id,r.version,JSON.stringify(s)])).r;
const claim=async(r:Room,role:Role|null,uid=ids[0])=>(await as<{r:Room}>(uid,'select public.claim_role($1,$2,$3) r',[r.id,role,r.version])).r;
const control=async(r:Room,action:string,uid=ids[0])=>(await as<{r:Room}>(uid,'select public.control_draft($1,$2,$3) r',[r.id,r.version,action])).r;
const join=async(r:Room,uid:string)=>(await as<{r:Room}>(uid,'select public.join_room($1,$2,$3) r',[r.slug,'a'.repeat(72),'Guest'])).r;
async function room(){const s=initialState(ids[0],'Host','tournament');s.dataset.pairs=[];return(await as<{r:Room}>(ids[0],'select public.create_room($1::jsonb,$2) r',[JSON.stringify(s),'a'.repeat(72)])).r;}
const profile=async(uid:string,pools=emptyPools(),version=0)=>(await as<{p:AccountProfile}>(uid,'select public.save_my_profile($1,$2::jsonb,$3) p',['Nico',JSON.stringify(pools),version])).p;

async function startOpen(r:Room){r=(await as<{r:Room}>(ids[0],'select public.set_lobby_mode($1,$2,$3) r',[r.id,r.version,'open'])).r;return save(r,startDraft(r.state));}
beforeAll(async()=>{db=new PGlite();await db.exec("create role anon;create role authenticated;create role service_role;create schema auth;create table auth.users(id uuid primary key,is_anonymous boolean default true,email_confirmed_at timestamptz,email text,encrypted_password text,raw_user_meta_data jsonb);create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;grant usage on schema auth to authenticated;grant execute on function auth.uid() to authenticated;");for(let i=0;i<ids.length;i++)await db.query('insert into auth.users(id,is_anonymous,email_confirmed_at) values($1,$2,$3)',[ids[i],i>1,i<2?'2026-11-16T00:00:00Z':null]);
 const migrations=readdirSync('supabase/migrations').sort();
 const upgrade='202612190031_personal_profile.sql';
 for(const f of migrations.filter(f=>f<upgrade))await db.exec(readFileSync('supabase/migrations/'+f,'utf8'));
 // Exercise an actual upgrade from 030 with populated, incomplete and empty pools.
 const legacy=(await db.query<AccountProfile>('insert into public.user_profiles(user_id,display_name,role_pools,version,onboarding_complete) values($1,$2,$3,7,false) returning *',
  [ids[0],'Legacy',{...emptyPools(),Top:['58'],ADC:['202']}])).rows[0];
 await db.exec(readFileSync('supabase/migrations/'+upgrade,'utf8'));
 expect((await db.query('select * from public.user_profiles')).rows).toEqual([{...legacy,main_role:null,rank:null}]);
 await db.query('delete from public.user_profiles where user_id=$1',[ids[0]]);
 for(const f of migrations.filter(f=>f>upgrade))await db.exec(readFileSync('supabase/migrations/'+f,'utf8'));
},30000);
afterAll(()=>db.close());beforeEach(()=>db.exec('begin'));afterEach(()=>db.exec('rollback'));
it('recovers invitations for existing members without changing the room or invalidating older links',async()=>{
 const r=await room(),before=structuredClone(r);
 const issued=(await as<{token:string}>(ids[0],'select public.issue_room_invitation($1) token',[r.id])).token;expect(issued).toHaveLength(72);
 await fails(()=>as(ids[1],'select public.issue_room_invitation($1)',[r.id]),'Access denied');
 const old=await join(r,ids[1]);expect(old.state.players).toHaveLength(2);
 const joined=(await as<{r:Room}>(ids[2],'select public.join_room($1,$2,$3) r',[r.slug,issued,'Recovered link'])).r;expect(joined.state.players).toHaveLength(3);
 const observerToken=(await as<{token:string}>(ids[1],'select public.issue_room_invitation($1) token',[r.id])).token;expect(observerToken).not.toBe(issued);
 const same=(await db.query<{r:Room}>('select to_jsonb(r) r from public.rooms r where id=$1',[r.id])).rows[0].r;expect(same).toEqual(joined);
 expect(before.state.picks).toEqual(same.state.picks);expect(before.state.bans).toEqual(same.state.bans);
 await fails(()=>as(ids[1],'select * from public.room_invites'),'permission');
 await as(ids[1],'select public.leave_room($1)',[r.id]);await fails(()=>as(ids[1],'select public.issue_room_invitation($1)',[r.id]),'Access denied');
 await as(ids[0],'select public.leave_room($1)',[r.id]);await as(ids[2],'select public.leave_room($1)',[r.id]);expect((await db.query<{n:number}>('select count(*)::int n from public.room_invites where room_id=$1',[r.id])).rows[0].n).toBe(0);
});
it('keeps verified profiles private, versioned and distinct from anonymous identities',async()=>{
 await fails(()=>profile(ids[2]),'verified email');let p=await profile(ids[0],{...emptyPools(),Top:['58','164']});expect(p.version).toBe(1);
 expect((await as<{n:number}>(ids[0],'select count(*)::int n from public.user_profiles')).n).toBe(1);expect((await as<{n:number}>(ids[1],'select count(*)::int n from public.user_profiles')).n).toBe(0);
 await fails(()=>as(ids[1],"update public.user_profiles set display_name='Forged' where user_id=$1",[ids[0]]),'permission denied');await fails(()=>profile(ids[0],emptyPools(),0),'Conflict');
 p=await profile(ids[0],{...p.role_pools,Mid:['103']},1);expect(p.version).toBe(2);expect(p.role_pools.Top).toEqual(['58','164']);
 await fails(()=>profile(ids[0],{...emptyPools(),Top:['58','58']},2),'Invalid candidate pool');await fails(()=>as(ids[0],'select public.save_my_profile($1,$2,$3)',['Nico',{Bot:['58']},2]),'Invalid personal role pools');
});
it('loads personal role pools over room preparation, with no silent profile write from room edits',async()=>{
 await profile(ids[0],{...emptyPools(),Top:['58','164'],Mid:['103']});let r=await room();r=(await as<{r:Room}>(ids[0],'select public.set_role_candidates($1,$2,$3,$4,$5) r',[r.id,'ally','Top',['266'],r.version])).r;
 r=await claim(r,'Top');expect(r.state.players[0].pool).toEqual(['58','164']);expect(r.state.rolePools?.ally?.Top).toBeUndefined();
 r=(await as<{r:Room}>(ids[0],'select public.set_role_candidates($1,$2,$3,$4,$5) r',[r.id,'ally','Top',['58','164','516'],r.version])).r;
 const stored=(await as<{role_pools:AccountProfile['role_pools'];version:number}>(ids[0],'select role_pools,version from public.user_profiles')).role_pools;expect(stored.Top).toEqual(['58','164']);expect(stored.Mid).toEqual(['103']);
 const p=await profile(ids[0],{...stored,Top:r.state.players[0].pool},1);expect(p.role_pools.Top).toHaveLength(3);
});
it('changes role with the champion and imports the new role preferences, even an empty list',async()=>{
 await profile(ids[0],{...emptyPools(),Top:['58'],Mid:['103']});let r=await claim(await room(),'Top');r=await startOpen(r);let s=structuredClone(r.state);s.picks.ally=[{role:'Top',championId:'58'}];r=await save(r,s);
 r=(await as<{r:Room}>(ids[0],'select public.move_live_role($1,$2,$3) r',[r.id,'Mid',r.version])).r;expect(r.state.players[0].pool).toEqual(['103']);expect(r.state.rolePools?.ally?.Top).toEqual([]);expect(r.state.picks.ally).toEqual([{role:'Mid',championId:'58'}]);
 r=(await as<{r:Room}>(ids[0],'select public.move_live_role($1,$2,$3) r',[r.id,'Support',r.version])).r;expect(r.state.players[0].pool).toEqual([]);expect(r.state.picks.ally[0].championId).toBe('58');
});
it('loads both role-specific profiles only after a consented live exchange',async()=>{
 await profile(ids[0],{...emptyPools(),Top:['58'],Mid:['7']});await profile(ids[1],{...emptyPools(),Top:['122'],Mid:['103']});let r=await room();r=await join(r,ids[1]);r=await claim(r,'Top');r=await claim(r,'Mid',ids[1]);r=await startOpen(r);let s=structuredClone(r.state);s.picks.ally=[{role:'Top',championId:'58'},{role:'Mid',championId:'103'}];r=await save(r,s);
 r=(await as<{r:Room}>(ids[0],'select public.move_live_role($1,$2,$3) r',[r.id,'Mid',r.version])).r;expect(r.state.players[0].role).toBe('Top');const q=(await db.query<{id:string}>('select id from public.role_swap_requests where room_id=$1',[r.id])).rows[0];
 r=(await as<{r:Room}>(ids[1],'select public.respond_role_swap($1,$2,true) r',[r.id,q.id])).r;expect(r.state.players[0].role).toBe('Mid');expect(r.state.players[0].pool).toEqual(['7']);expect(r.state.players[1].pool).toEqual(['122']);expect(r.state.picks.ally).toContainEqual({role:'Mid',championId:'58'});
});
it('admits ten participants without classes, derives observers from roles and allows a free role to be taken live',async()=>{
 let r=await room();r=await startOpen(r);for(const uid of ids.slice(1,10))r=await join(r,uid);expect(r.state.players).toHaveLength(10);expect(r.state.players.every(p=>p.role===null)).toBe(true);await fails(()=>join(r,ids[10]),'10 participants');
 await fails(()=>save(r,r.state,ids[2]),'Take a role');r=await claim(r,'Mid',ids[2]);r=(await as<{r:Room}>(ids[2],'select public.set_role_candidates($1,$2,$3,$4,$5) r',[r.id,'enemy','Top',['58'],r.version])).r;
 let s=structuredClone(r.state);s.picks.ally=[{role:'Mid',championId:'103'}];r=await save(r,s);r=await claim(r,null,ids[2]);expect(r.state.picks.ally).toContainEqual({role:'Mid',championId:'103'});r=await claim(r,'Mid',ids[3]);expect(r.state.players.find(p=>p.id===ids[3])?.role).toBe('Mid');await fails(()=>claim(r,'Mid',ids[4]),'Role already taken');
});
it('transfers hosting to any member including an observer without changing draft data',async()=>{
 let r=await room();r=await join(r,ids[2]);r=await claim(r,'Top');r=await startOpen(r);let s=structuredClone(r.state);s.picks.ally=[{role:'Top',championId:'58'}];r=await save(r,s);const before=structuredClone(r.state);
 await fails(()=>as(ids[2],'select public.transfer_host($1,$2,$3)',[r.id,ids[0],r.version]),'Only the host');await fails(()=>as(ids[0],'select public.transfer_host($1,$2,$3)',[r.id,ids[12],r.version]),'another room participant');
 r=(await as<{r:Room}>(ids[0],'select public.transfer_host($1,$2,$3) r',[r.id,ids[2],r.version])).r;expect(r.host_id).toBe(ids[2]);expect(r.state).toEqual(before);r=await control(r,'clear',ids[2]);await fails(()=>control(r,'clear',ids[0]),'Only the host');
});
it('blocks sign-in within room membership and preserves registered profiles when disposable rooms are deleted',async()=>{
 await profile(ids[0],{...emptyPools(),Top:['58']});expect((await as<{ok:boolean}>(ids[0],'select public.account_login_allowed() ok')).ok).toBe(true);const r=await room();expect((await as<{ok:boolean}>(ids[0],'select public.account_login_allowed() ok')).ok).toBe(false);
 await db.exec('delete from public.rooms');expect((await as<{n:number}>(ids[0],'select count(*)::int n from public.user_profiles')).n).toBe(1);expect((await as<{ok:boolean}>(ids[0],'select public.account_login_allowed() ok')).ok).toBe(true);
 await fails(()=>as(ids[0],'update public.account_features set email_login_ready=true'),'permission denied');expect((await as<{email_login_ready:boolean}>(ids[0],'select email_login_ready from public.account_features')).email_login_ready).toBe(false);expect(r.id).toBeTruthy();
});

it('clears each vacated role in setup, reloads the target personal pool and never changes saved preferences',async()=>{
 await profile(ids[0],{...emptyPools(),Mid:['103','84'],ADC:['222']});let r=await room();r=await claim(r,'Mid');expect(r.state.players[0].pool).toEqual(['103','84']);r=await claim(r,'ADC');expect(r.state.rolePools?.ally?.Mid).toEqual([]);expect(r.state.players[0].pool).toEqual(['222']);r=await claim(r,'Mid');expect(r.state.rolePools?.ally?.ADC).toEqual([]);expect(r.state.players[0].pool).toEqual(['103','84']);r=await claim(r,null);expect(r.state.rolePools?.ally?.Mid).toEqual([]);
 const saved=(await as<{role_pools:unknown;version:number}>(ids[0],'select role_pools,version from public.user_profiles'));expect(saved.role_pools).toMatchObject({Mid:['103','84'],ADC:['222']});expect(saved.version).toBe(1);
});
it('clears explicit candidates after live movement and observing while selected champions follow the existing rules',async()=>{
 await profile(ids[0],{...emptyPools(),Mid:['103'],ADC:['222']});let r=await claim(await room(),'Mid');r=await startOpen(r);const state=structuredClone(r.state);state.picks.ally=[{role:'Mid',championId:'103'}];r=await save(r,state);r=await claim(r,'ADC');expect(r.state.rolePools?.ally?.Mid).toEqual([]);expect(r.state.players[0].pool).toEqual(['222']);expect(r.state.picks.ally).toEqual([{role:'ADC',championId:'103'}]);r=await claim(r,null);expect(r.state.rolePools?.ally?.ADC).toEqual([]);expect(r.state.picks.ally).toEqual([{role:'ADC',championId:'103'}]);
});
it('clears a departing member pool from the role when they quit the room, preserving their profile',async()=>{
 await profile(ids[0],{...emptyPools(),Mid:['103']});let r=await room();r=await join(r,ids[2]);r=await claim(r,'Mid');await as(ids[0],'select public.leave_room($1)',[r.id]);const remaining=(await db.query<Room>('select * from public.rooms where id=$1',[r.id])).rows[0];expect(remaining.state.rolePools?.ally?.Mid).toEqual([]);expect((await as<{version:number}>(ids[0],'select version from public.user_profiles')).version).toBe(1);
});

async function ownedDraft(){let r=await room();r=await join(r,ids[1]);r=await join(r,ids[2]);r=await claim(r,'Top',ids[1]);r=await claim(r,'Mid',ids[2]);return startOpen(r);}
it('restricts direct selection, replacement and removal to the role owner or host',async()=>{
 let r=await ownedDraft(),s=structuredClone(r.state);s.picks.ally=[{role:'Top',championId:'58'}];await fails(()=>save(r,s,ids[2]),'Only the role owner or host');r=await save(r,s,ids[1]);
 s=structuredClone(r.state);s.picks.ally=[];await fails(()=>save(r,s,ids[2]),'Only the role owner or host');s.picks.ally=[{role:'Top',championId:'164'}];await fails(()=>save(r,s,ids[2]),'Only the role owner or host');
 s=structuredClone(r.state);s.picks.ally.push({role:'Mid',championId:'103'});r=await save(r,s,ids[2]);s=structuredClone(r.state);s.picks.ally=s.picks.ally.filter(p=>p.role!=='Mid');await fails(()=>save(r,s,ids[1]),'Only the role owner or host');r=await save(r,s);expect(r.state.picks.ally).toHaveLength(1);
 s=structuredClone(r.state);s.picks.ally=[{role:'Top',championId:'164'}];r=await save(r,s);expect(r.state.picks.ally[0].championId).toBe('164');
});
it('keeps other-player candidate editing collaborative in both setup and live without changing their selected champion',async()=>{
 let r=await room();r=await join(r,ids[1]);r=await join(r,ids[2]);r=await claim(r,'Top',ids[1]);r=await claim(r,'Mid',ids[2]);r=(await as<{r:Room}>(ids[2],'select public.set_role_candidates($1,$2,$3,$4,$5) r',[r.id,'ally','Top',['58','164'],r.version])).r;expect(r.state.players.find(p=>p.role==='Top')?.pool).toEqual(['58','164']);r=await startOpen(r);const s=structuredClone(r.state);s.picks.ally=[{role:'Top',championId:'58'}];r=await save(r,s,ids[1]);r=(await as<{r:Room}>(ids[2],'select public.set_role_candidates($1,$2,$3,$4,$5) r',[r.id,'ally','Top',['58','164','266'],r.version])).r;expect(r.state.picks.ally).toEqual([{role:'Top',championId:'58'}]);
});
it('rejects unconsented pick moves into or out of another occupied role and retains approved trades',async()=>{
 let r=await ownedDraft();const s=structuredClone(r.state);s.picks.ally=[{role:'Top',championId:'58'},{role:'Mid',championId:'103'},{role:'Jungle',championId:'64'}];r=await save(r,s);
 await fails(()=>as(ids[2],'select public.move_draft_pick($1,$2,$3,$4,$5)',[r.id,'ally','Top','Jungle',r.version]),'Only the role owner or host');await fails(()=>as(ids[2],'select public.move_draft_pick($1,$2,$3,$4,$5)',[r.id,'ally','Jungle','Top',r.version]),'Only the role owner or host');
 r=(await as<{r:Room}>(ids[2],'select public.move_draft_pick($1,$2,$3,$4,$5) r',[r.id,'ally','Mid','Top',r.version])).r;const q=(await db.query<{id:string}>('select id from public.pick_swap_requests where room_id=$1',[r.id])).rows[0];expect(r.state.picks.ally).toContainEqual({role:'Top',championId:'58'});r=(await as<{r:Room}>(ids[1],'select public.respond_pick_swap($1,$2,true) r',[r.id,q.id])).r;expect(r.state.picks.ally).toContainEqual({role:'Top',championId:'103'});expect(r.state.picks.ally).toContainEqual({role:'Mid',championId:'58'});
});
it('lets active players select free ally roles and opponents while preserving occupied selections',async()=>{
 let r=await ownedDraft();const s=structuredClone(r.state);s.picks.ally=[{role:'Jungle',championId:'64'}];s.picks.enemy=[{role:'Top',championId:'122'}];r=await save(r,s,ids[2]);expect(r.state.picks.enemy).toEqual(s.picks.enemy);expect(r.state.picks.ally).toEqual(s.picks.ally);
});
it('returns compact public reference pairs for the published role catalogue and context without room or account writes',async()=>{
 const sid='e'.repeat(64),state=initialState(ids[0],'P');const metadata={...state.dataset,pairs:undefined,snapshotId:sid};
 await db.query('insert into public.statistics_snapshots(id,metadata) values($1,$2)',[sid,JSON.stringify(metadata)]);
 const target={relation:'vs',candidateChampionId:'58',candidateRole:'Top',otherChampionId:'122',otherRole:'Top',delta2:2,games:3000};
 await db.query('insert into public.statistics_shards values($1,$2,$3)',[sid,'58:Top',JSON.stringify([target,{...target,otherChampionId:'51'}])]);
 await db.query('insert into public.statistics_shards values($1,$2,$3)',[sid,'164:Top',JSON.stringify([{...target,candidateChampionId:'164'}])]);
 await db.query('insert into public.statistics_role_catalogues values($1,$2)',[sid,JSON.stringify({...state.roleCatalogue,entries:[{championId:'58',role:'Top',lanePercent:90,games:30000,pickPercent:5},{championId:'164',role:'Top',lanePercent:1,games:300,pickPercent:.1}]})]);
 await fails(()=>as(ids[3],'select public.draft_reference_pairs($1,$2::jsonb)',[sid,JSON.stringify([{championId:'122',role:'Top'}])]),'Snapshot unavailable');
 await db.query('update public.statistics_snapshots set ready=true where id=$1',[sid]);
 const picks=[{championId:'122',role:'Top'}];const result=(await as<{p:unknown[]}>(ids[3],'select public.draft_reference_pairs($1,$2::jsonb) p',[sid,JSON.stringify([...picks,...picks])])).p;expect(result).toEqual([target]);
 expect((await as<{p:unknown[]}>(ids[3],'select public.draft_reference_pairs($1,$2::jsonb) p',[sid,'[]'])).p).toEqual([]);
 for(const bad of [null,{},Array(11).fill(picks[0]),[{championId:'122',role:'Unknown'}],[{championId:122,role:'Top'}]])await fails(()=>as(ids[3],'select public.draft_reference_pairs($1,$2::jsonb)',[sid,JSON.stringify(bad)]),'Invalid reference context');
 await db.exec('savepoint anon_read;set role anon');await expect(db.query('select public.draft_reference_pairs($1,$2::jsonb)',[sid,'[]'])).rejects.toThrow('permission denied');await db.exec('rollback to anon_read;release anon_read');
 expect((await db.query<{n:number}>('select count(*)::int n from public.rooms')).rows[0].n).toBe(0);
});

const personal = async (
  uid: string,
  version: number,
  role: string | null,
  rank: string | null,
  pools = emptyPools(),
) =>
  (
    await as<{ p: AccountProfile }>(uid, 'select public.save_my_player_profile($1,$2::jsonb,$3,$4,$5) p', [
      'Player',
      JSON.stringify(pools),
      version,
      role,
      rank,
    ])
  ).p;
it('keeps private preferences across legacy writes and single-role saves, including version conflicts', async () => {
  const all = { Top: ['58'], Jungle: ['64'], Mid: ['103'], ADC: ['202'], Support: ['89'] };
  const p = await personal(ids[0], 0, 'ADC', 'Diamond III', all);
  expect(p).toMatchObject({ main_role: 'ADC', rank: 'Diamond III', role_pools: all, version: 1 });
  await fails(() => personal(ids[2], 0, 'Mid', null), 'verified');
  await fails(() => personal(ids[0], 1, 'Bottom', null), 'Invalid main role');
  await fails(() => personal(ids[0], 1, null, 'Gold V'), 'Invalid rank');
  await fails(() => personal(ids[0], 0, null, null), 'Conflict');
  expect(await as(ids[1], 'select * from public.user_profiles')).toBeUndefined();
  const legacy = await profile(ids[0], all, 1);
  expect(legacy).toMatchObject({ main_role: 'ADC', rank: 'Diamond III', version: 2 });
  await db.query('update user_profiles set onboarding_complete=false where user_id=$1', [ids[0]]);
  const pool = (version: number, role = 'Top', uid = ids[0]) =>
    as<{ p: AccountProfile }>(uid, 'select public.save_my_role_pool($1,$2::jsonb,$3) p', [
      role,
      '["122"]',
      version,
    ]);
  await fails(() => pool(2, 'adc'), 'Invalid');
  await fails(() => pool(2, 'Mid', ids[2]), 'verified');
  await fails(() => pool(2, 'Mid', ids[1]), 'Conflict');
  expect((await pool(2)).p).toMatchObject({
    display_name: 'Nico',
    onboarding_complete: false,
    role_pools: { ...all, Top: ['122'] },
    rank: 'Diamond III',
    main_role: 'ADC',
    version: 3,
  });
  await fails(() => pool(2), 'Conflict');
  expect(await personal(ids[0], 3, null, null)).toMatchObject({
    main_role: null,
    rank: null,
    onboarding_complete: true,
  });
});
it('snapshots only rank for registered observers and loads the assigned pool irrespective of preference', async () => {
  await personal(ids[0], 0, 'Top', 'Master', { ...emptyPools(), Top: ['58'], Mid: ['103'] });
  await personal(ids[1], 0, 'Mid', 'Gold IV');
  let r = await room();
  expect(r.state.players[0]).toEqual({ id: ids[0], name: 'Host', role: null, pool: [], rank: 'Master' });
  r = await join(r, ids[1]);
  r = await join(r, ids[2]);
  expect(r.state.players[1]).toEqual({ id: ids[1], name: 'Guest', role: null, pool: [], rank: 'Gold IV' });
  expect(r.state.players[2]).not.toHaveProperty('rank');
  await personal(ids[1], 1, null, null);
  r = await claim(r, 'Top');
  expect(r.state.players[0].pool).toEqual(['58']);
  r = await claim(r, 'Mid');
  expect(r.state.players[0]).toMatchObject({ rank: 'Master', pool: ['103'] });
  expect(r.state.players[1].rank).toBe('Gold IV');
  r = await claim(r, null);
  expect(r.state.players[0]).toMatchObject({ role: null, rank: 'Master' });
});

it('032 preserves mixed occupants, private data and rank snapshots through partial imports and Save pool', async()=>{
 const pools={...emptyPools(),Top:['58'],Mid:['103']};
 await personal(ids[0],0,'Mid','Master',pools);
 await personal(ids[1],0,'ADC',null);
 const profiles=async()=>(await db.query('select * from public.user_profiles order by user_id')).rows;
 const before=await profiles();
 let r=await join(await join(await room(),ids[1]),ids[2]);
 r=await claim(await claim(await claim(r,'Top'),'Mid',ids[1]),'Jungle',ids[2]);
 const state=structuredClone(r.state);state.players[0].pool=['86'];r=await save(r,state);
 const humans=structuredClone(r.state.players);
 const {id}=await as<{id:string}>(ids[0],"select save_scout_player(null,'Scout','Mid','Silver II',$1,0)->>'id' id",[pools]);
 const apply=async(role:Role)=>{
  const roster={Top:null,Jungle:null,Mid:null,ADC:null,Support:null,[role]:id};
  const {tid}=await as<{tid:string}>(ids[0],"select save_scout_team(null,'Flex',$1,0)->>'id' tid",[roster]);
  return (await as<{r:Room}>(ids[0],"select import_scouting($1,'ally',null,null,$2,$3,1) r",[r.id,tid,r.version])).r;
 };
 r=await apply('Support');
 expect(r.state.players).toEqual(humans);
 expect(await profiles()).toEqual(before);
 const {p}=await as<{p:AccountProfile}>(ids[0],"select save_my_role_pool('Top',$1,1) p",[JSON.stringify(r.state.players[0].pool)]);
 expect(p).toMatchObject({rank:'Master',main_role:'Mid',role_pools:{...pools,Top:['86']}});
 const saved=await profiles();
 r=await apply('Top');
 expect(r.state.players).toEqual([{...humans[0],role:null,pool:[]},...humans.slice(1)]);
 expect(r.state.players[0].rank).toBe('Master');
 expect(r.state.lineups?.ally).toEqual({Top:{id,name:'Scout',rank:'Silver II',main_role:'Mid'}});
 expect(r.state.rolePools?.ally?.Top).toEqual(['58']);
 expect(await profiles()).toEqual(saved);
});

// 035. Use the real Room RPCs and the complete trigger chain.
async function swapRoom(){
 let r=await room();
 for(const uid of ids.slice(1,5)) r=await join(r,uid);
 const roles=['Top','Jungle','Mid'] as const;
 for(const [i,role] of roles.entries()) {
  r=await claim(r,role,ids[i+1]);
  r=(await as<{r:Room}>(ids[0],'select public.set_role_candidates($1,$2,$3,$4,$5) r',[r.id,'ally',role,['58','64','103'],r.version])).r;
 }
 r=await startOpen(r);
 const s=structuredClone(r.state);
 s.picks.ally=roles.map((role,i)=>({role,championId:['58','64','103'][i]}));
 return save(r,s);
}
function offerFor(r:Room,n=2){
 const seats=r.state.picks.ally.slice(-n);
 return {team:'ally',before:0,after:.12,projected:true,
  moves:seats.map((current,i)=>({current,proposed:{role:current.role,championId:seats[(i+1)%n].championId}}))};
}
const offerSwap=async(r:Room,uid=ids[1],offer=offerFor(r))=>
 (await as<{r:Room}>(uid,'select public.propose_suggested_swap($1,$2,$3::jsonb) r',[r.id,r.version,JSON.stringify(offer)])).r;
const answerSwap=async(r:Room,uid:string,yes=true,id=r.suggested_swaps![0].id)=>
 (await as<{r:Room}>(uid,'select public.respond_suggested_swap($1,$2,$3) r',[r.id,id,yes])).r;

it('035 permits outside proposals without votes and commits only once with atomic Undo/Redo',async()=>{
 const r=await swapRoom(),q=await offerSwap(r);
 expect(q.suggested_swaps![0]).toMatchObject({accepted:[],required:[ids[2],ids[3]]});
 await fails(()=>answerSwap(q,ids[0]),'Only affected');
 await fails(()=>answerSwap(q,ids[1]),'Only affected');
 await fails(()=>offerSwap(q),'already pending');
 await fails(()=>offerSwap(r),'Conflict');
 await fails(()=>as(ids[2],"select public.move_draft_pick($1,'ally','Jungle','Mid',$2)",[r.id,q.version]),'already pending');
 const a=await answerSwap(q,ids[2]);
 expect(a.state).toEqual(r.state);
 expect((await answerSwap(a,ids[2])).version).toBe(a.version);
 const b=await answerSwap(q,ids[3]);
 expect(b.state.picks.ally.map(p=>p.role)).toEqual(['Top','Mid','Jungle']);
 expect(b.state.players).toEqual(r.state.players);
 expect(b.undo_count).toBe(r.undo_count!+1);
 expect(b.state.history.length).toBe(r.state.history.length+1);
 await fails(()=>answerSwap(q,ids[3]),'expired');
 const back=await control(b,'undo');
 expect(back.state.picks).toEqual(r.state.picks);
 expect((await control(back,'redo')).state.picks).toEqual(b.state.picks);
});
it('035 checks consent, refusal, expiry, cancellation and changed context for a three-way cycle',async()=>{
 let r=await swapRoom();
 const cycle=offerFor(r,3);
 await fails(()=>offerSwap(r,ids[4],cycle),'Take a role');
 r=await offerSwap(r,ids[1],cycle);
 const q=r.suggested_swaps![0];
 expect(q.accepted).toEqual([ids[1]]);
 r=await answerSwap(r,ids[2]);
 expect(r.suggested_swaps![0].expires_at).toBe(q.expires_at);
 const rejected=await answerSwap(r,ids[3],false);
 expect(rejected.state).toEqual(r.state);
 expect(rejected.suggested_swaps).toEqual([]);
 r=await offerSwap(rejected,ids[0],cycle);
 expect(r.suggested_swaps![0].accepted).toEqual([]);
 r=await answerSwap(r,ids[0],false);
 r=await offerSwap(r);
 await db.query("update public.rooms set suggested_swaps=jsonb_set(suggested_swaps,'{0,expires_at}',to_jsonb(now()-interval '1 minute')) where id=$1",[r.id]);
 await fails(()=>answerSwap(r,ids[2]),'expired');
 r=await offerSwap(r);
 const s=structuredClone(r.state);s.bans.enemy[0]='266';
 const changed=await save(r,s);
 expect(changed.suggested_swaps).toEqual([]);
 await fails(()=>answerSwap(r,ids[3]),'expired');
 const pending=await offerSwap(changed,ids[1],cycle);
 const applied=await answerSwap(await answerSwap(pending,ids[3]),ids[2]);
 expect(applied.state.picks.ally.map(p=>p.role)).toEqual(['Mid','Top','Jungle']);
});
it('035 rejects invented, duplicate or ineligible assignments and direct writes',async()=>{
 const r=await swapRoom(),bad=offerFor(r);
 bad.moves[0].proposed.championId='266';
 await fails(()=>offerSwap(r,ids[0],bad),'Ineligible');
 bad.moves[0].proposed.championId='58';
 await fails(()=>offerSwap(r,ids[0],bad),'Only selected');
 bad.moves[0]=bad.moves[1];
 await fails(()=>offerSwap(r,ids[0],bad),'Invalid swap');
 await fails(()=>as(ids[1],"update public.rooms set suggested_swaps='[]' where id=$1",[r.id]),'permission denied');
 await fails(()=>as(ids[1],"select public.commit_suggested_swap(r,'{}') from public.rooms r"),'permission denied');
});

it.each(['ranked','tournament'])('035 only rearranges already confirmed enemy picks in %s using the live pool',async mode=>{
 let r=await room();
 const pool={Top:['64'],Jungle:['58']};
 r=await save(r,{...r.state,rolePools:{enemy:pool}});
 r=(await as<{r:Room}>(ids[0],'select public.set_lobby_mode($1,$2,$3) r',[r.id,r.version,mode])).r;
 r=await save(r,startDraft(r.state));
 while(stage(r.state)?.kind!=='pick')r=await save(r,advanceDraft(r.state));
 r=await save(r,advanceDraft({...r.state,picks:{ally:[{role:'Top',championId:'103'}],enemy:[]}}));
 const picks=[{role:'Top',championId:'58'},{role:'Jungle',championId:'64'}] as const;
 r=await save(r,advanceDraft({...r.state,picks:{...r.state.picks,enemy:[...picks]}}));
 const offer={team:'enemy',before:0,after:-.1,projected:true,moves:picks.map((current,i)=>({current,proposed:{role:current.role,championId:picks[1-i].championId}}))};
 if(mode==='ranked'){
  await fails(()=>offerSwap(r,ids[0],offer),'Ineligible');
  r=await save(r,{...r.state,rankedEnemyPools:pool});
 }
 const next=await offerSwap(r,ids[0],offer);
 expect(next.state.picks.enemy.map(p=>p.role)).toEqual(['Jungle','Top']);
 expect(next.state.draftHistory).toEqual(r.state.draftHistory);
 expect(next.state.draftStep).toBe(r.state.draftStep);
 expect((await control(next,'undo')).state.picks).toEqual(r.state.picks);
});
