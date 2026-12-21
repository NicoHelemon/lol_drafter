import {addRoleCandidate} from './legacyCandidate';
import {importAnalysisTeam,importAnalysisPlayer,emptyAnalysisTeam} from '../src/analysis/teams';
import {PGlite} from '@electric-sql/pglite';
import {readFileSync,readdirSync} from 'node:fs';
import {beforeAll,afterAll,beforeEach,afterEach,it,expect} from 'vitest';
import {initialState} from '../src/data/provider';
import {ROLES,type LinkedPlayer,type Room,type Role,type ScoutPlayer,type ScoutTeam} from '../src/domain/types';
import {emptyRolePools,importProfiles,claimImportedSeats} from '../src/domain/scouting';
import {rolePool,setRolePool,reconcileRolePools} from '../src/domain/rolePools';
import {draftCandidates} from '../src/domain/automaticCandidates';
import {startDraft,advanceDraft,chooseBan} from '../src/domain/progression';
const ids=['00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000002','00000000-0000-4000-8000-000000000003','00000000-0000-4000-8000-000000000004','00000000-0000-4000-8000-000000000005'];let db:PGlite;let upgradeBefore:Room,upgradeAfter:Room,upgradeGuards:string[];
async function as<T>(uid:string,sql:string,args:unknown[]=[]){await db.exec('savepoint actor');await db.exec(`set role authenticated;set request.jwt.claim.sub='${uid}'`);try{return(await db.query<T>(sql,args)).rows[0];}catch(e){await db.exec('rollback to actor');throw e;}finally{await db.exec('reset role;release actor');}}
const save=async(r:Room,s:Room['state'],uid=ids[0])=>(await as<{r:Room}>(uid,'select public.save_room($1,$2,$3::jsonb) r',[r.id,r.version,JSON.stringify(s)])).r;
const player=async(name='Scout',uid=ids[0],role:Role='Top')=>(await as<{p:ScoutPlayer}>(uid,'select public.save_scout_player(null,$1,$2,$3,$4::jsonb,0) p',[name,role,'Diamond III',JSON.stringify({...emptyRolePools(),Top:['58','164'],Mid:['103']})])).p;
async function room(mode='tournament'){const s=initialState(ids[0],'Host',mode as 'tournament');return(await as<{r:Room}>(ids[0],'select public.create_room($1::jsonb,$2) r',[JSON.stringify(s),'a'.repeat(72)])).r;}
const load=async(r:Room,p:ScoutPlayer|null,role:Role='Top',team='ally',uid=ids[0])=>(await as<{r:Room}>(uid,'select public.import_scouting($1,$2,$3,$4,null,$5) r',[r.id,team,role,p?.id??null,r.version])).r;
beforeAll(async()=>{db=new PGlite();await db.exec("create role anon;create role authenticated;create role service_role;create schema auth;create table auth.users(id uuid primary key,is_anonymous boolean default true,email_confirmed_at timestamptz,email text,encrypted_password text,raw_user_meta_data jsonb);create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;grant usage on schema auth to authenticated;grant execute on function auth.uid() to authenticated;");for(const id of ids)await db.query('insert into auth.users(id) values($1)',[id]);for(const f of readdirSync('supabase/migrations').sort()){
 if(f==='202612160030_single_seat_occupants.sql'){
  await db.exec(`update auth.users set is_anonymous=false,email_confirmed_at=now() where id in ('${ids[0]}','${ids[1]}');begin`);
  const profile=await player('Upgrade');let r=await room();r=(await as<{r:Room}>(ids[0],'select public.claim_role($1,$2,$3) r',[r.id,'Top',r.version])).r;r=await load(r,profile);r=await save(r,{...r.state,openDraft:true});r=await save(r,startDraft(r.state));r=await save(r,addRoleCandidate(r.state,'ally','Top','58',ids[0],true));upgradeBefore=r;await db.exec("commit;set request.jwt.claim.sub=''");
 }
 if(f==='202612190032_partial_team_rosters.sql'){
  await db.exec('begin');
  const roster:Record<string,string>={};
  for(const role of ROLES)roster[role]=(await player(role)).id;
  const legacy=await saveTeam(roster);
  await expect(saveTeam({...roster,Top:null})).rejects.toThrow('five different');
  await db.exec("commit;set request.jwt.claim.sub=''");
  await db.exec(readFileSync('supabase/migrations/'+f,'utf8'));
  expect((await db.query('select to_jsonb(t) team from scout_teams t')).rows).toEqual([{team:legacy}]);
  await db.exec('begin');
  await saveTeam(vacant);
  await saveTeam({...vacant,Top:roster.Top});
  await player('Second owner',bob);
  await db.exec("commit;set request.jwt.claim.sub=''");
 }else if(f==='202612190033_shared_libraries.sql'){
  const data=async()=>(await db.query("select to_jsonb(t)-'library_id'-'updated_by' row_data from scout_teams t union all select to_jsonb(p)-'library_id'-'updated_by' from scout_players p order by 1")).rows;
  const before=await data();
  await db.exec(readFileSync('supabase/migrations/'+f,'utf8'));
  expect(await data()).toEqual(before);
  await db.exec('begin');
  expect((await as<{n:number}>(alice,'select count(*)::int n from scout_teams')).n).toBe(3);
  expect((await as<{n:number}>(bob,'select count(*)::int n from scout_teams')).n).toBe(0);
  expect((await as<{n:number}>(bob,'select count(*)::int n from scout_players')).n).toBe(1);
  await db.exec("rollback;delete from scout_teams");
 }else await db.exec(readFileSync('supabase/migrations/'+f,'utf8'));
}
 upgradeAfter=(await db.query<Room>('select * from public.rooms where id=$1',[upgradeBefore.id])).rows[0];
 upgradeGuards=(await db.query<{name:string}>("select tgname name from pg_trigger where tgrelid='public.rooms'::regclass and tgenabled='O' and tgname in ('aab_guard_room_lineups','guard_live_roles')")).rows.map(r=>r.name);
 await db.query('delete from public.rooms where id=$1',[upgradeBefore.id]);await db.exec('delete from public.scout_players');},30000);
afterAll(()=>db.close());beforeEach(()=>db.exec('begin'));afterEach(()=>db.exec('rollback'));
it('keeps libraries private, validates rank/pools, rejects stale writes and anonymous edits',async()=>{
 await expect(as(ids[2],"select public.apply_personal_pools('{}','{}')")).rejects.toThrow('permission denied');
 const p=await player();expect(p.rank).toBe('Diamond III');expect((await as<{n:number}>(ids[1],'select count(*)::int n from public.scout_players')).n).toBe(0);
 await expect(as(ids[1],'select public.save_scout_player($1,$2,$3,$4,$5::jsonb,$6)',[p.id,'Forged','Top',null,JSON.stringify(p.role_pools),p.version])).rejects.toThrow('not found');
 await expect(player('Anon',ids[2])).rejects.toThrow('Sign in');
 await expect(as(ids[0],'select public.save_scout_player($1,$2,$3,$4,$5::jsonb,$6)',[p.id,'Scout','Top','Diamond V',JSON.stringify(p.role_pools),p.version])).rejects.toThrow('rank');
 await expect(as(ids[0],'select public.save_scout_player($1,$2,$3,$4,$5::jsonb,0)',[p.id,'Scout','Top',null,JSON.stringify(p.role_pools)])).rejects.toThrow('Conflict');
});
it('requires five distinct owned profiles per team, protects referenced players and imports the whole roster atomically',async()=>{
 const profiles:ScoutPlayer[]=[];for(const r of ROLES)profiles.push(await player(r,ids[0],r));
 const roster=Object.fromEntries(ROLES.map((r,i)=>[r,profiles[i].id]));
 const t=(await as<{t:ScoutTeam}>(ids[0],'select public.save_scout_team(null,$1,$2::jsonb,0) t',['Polylan',JSON.stringify(roster)])).t;
 await expect(as(ids[0],'select public.delete_scout_entry($1,$2,$3)',[profiles[0].id,'player',1])).rejects.toThrow('teams');
 await expect(as(ids[0],'select public.save_scout_team(null,$1,$2::jsonb,0)',['Bad',JSON.stringify({...roster,Mid:roster.Top})])).rejects.toThrow('different');
 const before=await room();const r=(await as<{r:Room}>(ids[0],'select public.import_scouting($1,$2,null,null,$3,$4) r',[before.id,'enemy',t.id,before.version])).r;
 expect(r.version).toBe(before.version+1);expect(r.state.players).toEqual(before.state.players);expect(r.state.picks).toEqual(before.state.picks);expect(r.state.lineupTeams?.enemy?.name).toBe('Polylan');
 for(const role of ROLES){expect(r.state.lineups?.enemy?.[role]?.name).toBe(role);expect(rolePool(r.state,'enemy',role)).toEqual(profiles[ROLES.indexOf(role)].role_pools[role]);}
});
it('replaces a real occupant with an independent imported snapshot, preserving host and saved pools',async()=>{
 const p=await player();let r=await room();
 await db.query('insert into public.user_profiles(user_id,display_name,role_pools) values($1,$2,$3::jsonb)',[ids[0],'Host',JSON.stringify({...emptyRolePools(),Top:['86']})]);
 r=(await as<{r:Room}>(ids[0],'select public.claim_role($1,$2,$3) r',[r.id,'Top',r.version])).r;expect(rolePool(r.state,'ally','Top')).toEqual(['86']);
 const before=r;r=await load(r,p);expect(r.state).toEqual(importProfiles(before.state,'ally',{Top:p}));expect(r.state.players[0].role).toBeNull();expect(r.state.players[0].pool).toEqual([]);expect(r.host_id).toBe(ids[0]);
 r=(await as<{r:Room}>(ids[0],'select public.set_role_candidates($1,$2,$3,$4::jsonb,$5) r',[r.id,'ally','Top','["58","86"]',r.version])).r;
 expect(rolePool(r.state,'ally','Top')).toEqual(['58','86']);expect(r.state.players[0].pool).toEqual([]);
 expect((await as<{p:ScoutPlayer}>(ids[0],'select to_jsonb(p) p from public.scout_players p where id=$1',[p.id])).p.role_pools.Top).toEqual(['58','164']);
 await as(ids[0],'select public.save_scout_player($1,$2,$3,$4,$5::jsonb,$6)',[p.id,'Updated source','Top',p.rank,JSON.stringify({...p.role_pools,Top:['31']}),p.version]);
 expect(rolePool(r.state,'ally','Top')).toEqual(['58','86']);expect(r.state.lineups?.ally?.Top?.name).toBe('Scout');
 r=(await as<{r:Room}>(ids[0],'select public.claim_role($1,$2,$3) r',[r.id,'Top',r.version])).r;expect(r.state.lineups?.ally?.Top).toBeUndefined();expect(rolePool(r.state,'ally','Top')).toEqual(['86']);
 r=(await as<{r:Room}>(ids[0],'select public.claim_role($1,null,$2) r',[r.id,r.version])).r;expect(rolePool(r.state,'ally','Top')).toEqual([]);
 r=await load(r,p);r=await load(r,null);expect(rolePool(r.state,'ally','Top')).toEqual([]);expect(r.state.players[0].role).toBeNull();
 expect((await db.query<{p:string[]}>("select role_pools->'Top' p from public.user_profiles where user_id=$1",[ids[0]])).rows[0].p).toEqual(['86']);
});
it('lets a non-host claim a virtual role with their saved pool, or an empty pool for a guest, including during a draft',async()=>{
 const p=await player();let r=await load(await room(),p);r=await load(r,p,'Top','enemy');
 r=(await as<{r:Room}>(ids[2],'select public.join_room($1,$2,$3) r',[r.slug,'a'.repeat(72),'Guest'])).r;
 const forged=structuredClone(r.state);forged.lineups!.ally!.Top!.name='Forged';
 await expect(save(r,forged,ids[2])).rejects.toThrow();
 r=(await as<{r:Room}>(ids[2],'select public.claim_role($1,$2,$3) r',[r.id,'Mid',r.version])).r;
 r=(await as<{r:Room}>(ids[2],'select public.set_role_candidates($1,$2,$3,$4::jsonb,$5) r',[r.id,'ally','Mid','["103"]',r.version])).r;
 const altered=structuredClone(r.state);altered.players.find(p=>p.id===ids[2])!.role='Top';altered.lineups!.enemy!.Top!.name='Forged';await expect(save(r,altered,ids[2])).rejects.toThrow('Only the host');
 r=(await as<{r:Room}>(ids[2],'select public.claim_role($1,$2,$3) r',[r.id,'Top',r.version])).r;expect(r.state.lineups?.ally?.Top).toBeUndefined();expect(rolePool(r.state,'ally','Top')).toEqual([]);
 r=await load(r,p);expect(r.state.players.find(p=>p.id===ids[2])?.role).toBeNull();
 r=await save(r,{...r.state,openDraft:true});r=await save(r,startDraft(r.state));
 const next=addRoleCandidate(r.state,'ally','Top','266',ids[0],true);r=await save(r,next);const picks=structuredClone(r.state.picks);
 r=(await as<{r:Room}>(ids[1],'select public.join_room($1,$2,$3) r',[r.slug,'a'.repeat(72),'Member'])).r;
 await db.query('insert into public.user_profiles(user_id,display_name,role_pools) values($1,$2,$3::jsonb)',[ids[1],'Member',JSON.stringify({...emptyRolePools(),Top:['86'],Mid:['103']})]);
 const fake=structuredClone(r.state);delete fake.lineups!.ally!.Top;await expect(save(r,fake,ids[1])).rejects.toThrow();
 r=(await as<{r:Room}>(ids[1],'select public.claim_role($1,$2,$3) r',[r.id,'Top',r.version])).r;expect(r.state.lineups?.ally?.Top).toBeUndefined();expect(r.state.picks).toEqual(picks);expect(rolePool(r.state,'ally','Top')).toEqual(['86']);
 await expect(as(ids[2],'select public.claim_role($1,$2,$3)',[r.id,'Top',r.version])).rejects.toThrow('Role already taken');
 await expect(as(ids[1],'select public.claim_role($1,$2,$3)',[r.id,'Mid',r.version-1])).rejects.toThrow('Conflict');
});
it('replaces all five human seats atomically on team import and clears the team label when someone rejoins',async()=>{
 const profiles:ScoutPlayer[]=[];for(const role of ROLES)profiles.push(await player(role,ids[0],role));
 const roster=Object.fromEntries(ROLES.map((role,i)=>[role,profiles[i].id]));
 const t=(await as<{t:ScoutTeam}>(ids[0],'select public.save_scout_team(null,$1,$2::jsonb,0) t',['Team',JSON.stringify(roster)])).t;
 let r=await room();r=(await as<{r:Room}>(ids[0],'select public.claim_role($1,$2,$3) r',[r.id,'Top',r.version])).r;
 for(let i=1;i<5;i++){r=(await as<{r:Room}>(ids[i],'select public.join_room($1,$2,$3) r',[r.slug,'a'.repeat(72),'Member '+i])).r;r=(await as<{r:Room}>(ids[i],'select public.claim_role($1,$2,$3) r',[r.id,ROLES[i],r.version])).r;}
 r=(await as<{r:Room}>(ids[0],'select public.import_scouting($1,$2,null,null,$3,$4) r',[r.id,'ally',t.id,r.version])).r;
 expect(r.state.players.every(p=>p.role===null)).toBe(true);expect(r.host_id).toBe(ids[0]);expect(r.state.lineupTeams?.ally?.name).toBe('Team');expect(Object.keys(r.state.lineups!.ally!)).toHaveLength(5);
 r=(await as<{r:Room}>(ids[1],'select public.claim_role($1,$2,$3) r',[r.id,'Mid',r.version])).r;
 expect(r.state.lineupTeams?.ally).toBeUndefined();expect(r.state.lineups?.ally?.Mid).toBeUndefined();expect(r.state.lineups?.ally?.Top?.id).toBe(profiles[0].id);
});
it('replacing a virtual seat during a live role move preserves role-move semantics and removes only the target profile',async()=>{
 const top=await player(),mid=await player('Mid',ids[0],'Mid');let r=await load(await room(),mid,'Mid');r=await load(r,top);
 r=(await as<{r:Room}>(ids[0],'select public.claim_role($1,$2,$3) r',[r.id,'Top',r.version])).r;
 r=await save(r,{...r.state,openDraft:true});r=await save(r,startDraft(r.state));r=await save(r,addRoleCandidate(r.state,'ally','Top','58',ids[0],true));
 r=(await as<{r:Room}>(ids[0],'select public.claim_role($1,$2,$3) r',[r.id,'Mid',r.version])).r;
 expect(r.state.players[0].role).toBe('Mid');expect(r.state.lineups?.ally?.Mid).toBeUndefined();expect(r.state.picks.ally).toContainEqual({role:'Mid',championId:'58'});expect(rolePool(r.state,'ally','Mid')).toEqual([]);
});
it('limits imports to the host and lobby, rejects foreign profiles, duplicate seats and stale room versions',async()=>{
 const p=await player(),foreign=await player('Foreign',ids[1]);let r=await room();
 await expect(load(r,foreign)).rejects.toThrow('not found');
 r=(await as<{r:Room}>(ids[1],'select public.join_room($1,$2,$3) r',[r.slug,'a'.repeat(72),'Guest'])).r;
 await expect(load(r,p,'Top','ally',ids[1])).rejects.toThrow('Only the host');r=await load(r,p);
 await expect(load(r,p,'Mid')).rejects.toThrow('duplicate');
 await expect(as(ids[0],'select public.import_scouting($1,$2,$3,$4,null,$5)',[r.id,'ally','Mid',p.id,r.version-1])).rejects.toThrow('Conflict');
 r=await save(r,startDraft(r.state));await expect(load(r,null)).rejects.toThrow('lobby');
 const s=structuredClone(r.state);s.lineups!.ally!.Top!.name='Forged';await expect(save(r,s)).rejects.toThrow('lobby');
 await expect(load(await room('ranked'),p,'Top','enemy')).rejects.toThrow('Invalid team');
});
it('allows an anonymous participant who becomes host to remove a copied profile',async()=>{
 const p=await player();let r=await load(await room(),p);
 r=(await as<{r:Room}>(ids[2],'select public.join_room($1,$2,$3) r',[r.slug,'a'.repeat(72),'Observer'])).r;
 r=(await as<{r:Room}>(ids[0],'select public.transfer_host($1,$2,$3) r',[r.id,ids[2],r.version])).r;
 r=await load(r,null,'Top','ally',ids[2]);expect(r.state.lineups?.ally?.Top).toBeUndefined();expect(rolePool(r.state,'ally','Top')).toEqual([]);
});
it('browser imports release real occupants and self-claims replace only the target snapshot',()=>{
 const p={id:'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',name:'Scout',main_role:'Top' as const,rank:null,role_pools:{...emptyRolePools(),Top:['58']},version:1};
 const before=initialState('p','P','tournament');before.players[0].role='Top';before.players[0].pool=['86'];
 const imported=importProfiles(before,'ally',{Top:p});expect(imported.players[0].role).toBeNull();expect(before.players[0].role).toBe('Top');expect(rolePool(imported,'ally','Top')).toEqual(['58']);
 const next=structuredClone(imported);next.players[0].role='Top';next.players[0].pool=['122'];
 const claimed=reconcileRolePools(imported,claimImportedSeats(imported,next));expect(claimed.lineups?.ally?.Top).toBeUndefined();expect(rolePool(claimed,'ally','Top')).toEqual(['122']);
 expect(rolePool(setRolePool(imported,'ally','Top',['164']),'ally','Top')).toEqual(['164']);
});
it('upgrades an existing live dual-occupant room without losing its profiles or draft and re-enables all guards',()=>{
 expect(upgradeBefore.state.players[0].role).toBe('Top');expect(upgradeBefore.state.lineups?.ally?.Top).toBeDefined();expect(upgradeAfter.version).toBe(upgradeBefore.version+1);expect(upgradeAfter.host_id).toBe(upgradeBefore.host_id);expect(upgradeAfter.state.players[0].role).toBeNull();expect(upgradeAfter.state.lineups).toEqual(upgradeBefore.state.lineups);expect(upgradeAfter.state.picks).toEqual(upgradeBefore.state.picks);expect(upgradeAfter.state.bans).toEqual(upgradeBefore.state.bans);expect(upgradeAfter.state.dataset).toEqual(upgradeBefore.state.dataset);expect(upgradeAfter.undo_count).toBe(0);expect(upgradeGuards).toHaveLength(2);
});

for(const previous of ['open','tournament'] as const)it(`isolates shared Ranked candidates and recovers ${previous} scouting`,async()=>{
 let r=await room();
 const mode=async(m:string)=>(await as<{r:Room}>(ids[0],'select public.set_lobby_mode($1,$2,$3) r',[r.id,r.version,m])).r;
 const control=async(a:string)=>(await as<{r:Room}>(ids[0],'select public.control_draft($1,$2,$3) r',[r.id,r.version,a])).r;
 r=await mode(previous);
 r=await load(r,await player(),'Top','enemy');
 r=await save(r,setRolePool({...r.state,side:'red'},'enemy','Mid',['7']));
 r=(await as<{r:Room}>(ids[2],'select public.join_room($1,$2,$3) r',[r.slug,'a'.repeat(72),'Guest'])).r;
 r=(await as<{r:Room}>(ids[2],'select public.claim_role($1,$2,$3) r',[r.id,'Support',r.version])).r;
 const prepared=r.state;
 r=await mode('ranked');
 expect(rolePool(r.state,'enemy','Top')).toEqual([]);
 r=await save(r,startDraft(r.state));
 const unknown={...r.state,rolePools:undefined,lineups:undefined};
 for(const fits of [true,false]){
  const candidates=draftCandidates(r.state,'enemy','Top',fits);
  expect(candidates).toEqual(draftCandidates(unknown,'enemy','Top',fits));
  expect(candidates.pool.length).toBeGreaterThanOrEqual(5);
 }
 r=await save(r,chooseBan(r.state,'enemy',0,'122'));
 r=await save(r,advanceDraft(r.state));
 const stale=r;
 r=await save(r,addRoleCandidate(r.state,'enemy','Top','58',ids[2],false),ids[2]);
 expect(r.state.picks.enemy).toEqual([{role:'Top',championId:'58'}]);
 await expect(save(stale,stale.state)).rejects.toThrow('Conflict');
 const shared=await as<Room>(ids[0],'select * from public.rooms where id=$1',[r.id]);
 expect(rolePool(shared.state,'enemy','Top')).toEqual(['58']);
 expect(rolePool(shared.state,'enemy','Mid')).toEqual([]);
 r=await save(r,setRolePool(r.state,'enemy','Mid',['84']),ids[2]);
 r=await control('clear');
 expect(r.state.picks.enemy).toEqual([]);
 expect(rolePool(r.state,'enemy','Mid')).toEqual(['84']);
 r=await control('undo');
 expect(r.state.picks.enemy).toHaveLength(1);
 expect(r.state.bans.enemy[0]).toBe('122');
 r=await control('redo');
 expect(r.state.picks.enemy).toEqual([]);
 expect(rolePool(r.state,'enemy','Top')).toEqual(['58']);
 r=await control('lobby');
 expect(r.undo_count).toBe(0);
 expect(rolePool(r.state,'enemy','Mid')).toEqual([]);
 r=await save(r,startDraft(r.state));
 expect(rolePool(r.state,'enemy','Mid')).toEqual([]);
 r=await control('lobby');
 r=await mode(previous);
 expect(r.state.lineups).toEqual(prepared.lineups);
 expect(r.state.rolePools).toEqual(prepared.rolePools);
 r=await save(r,startDraft(r.state));
 expect(rolePool(r.state,'enemy','Top')).toEqual(['58','164']);
 expect(rolePool(r.state,'enemy','Mid')).toEqual(['7']);
});

const vacant={Top:null,Jungle:null,Mid:null,ADC:null,Support:null};
const saveTeam=async(roster:unknown,old?:ScoutTeam)=>(await as<{t:ScoutTeam}>(ids[0],
 "select save_scout_team($1,'Squad',$2,$3) t",[old?.id??null,JSON.stringify(roster),old?.version??0])).t;
it('032 validates five explicit keys, owners and distinct non-null references across 0–5 players',async()=>{
 let t=await saveTeam(vacant);
 for(const role of ROLES)t=await saveTeam({...t.roster,[role]:(await player(role)).id},t);
 expect(t.version).toBe(6);
 const foreign=await player('Other',ids[1]);
 for(const invalid of [{},[],{...vacant,Other:null}, {...vacant,Top:undefined},...['',false,{},foreign.id,ids[3]].map(Top=>({...vacant,Top})),{...t.roster,Top:t.roster.Mid}]){
  await expect(saveTeam(invalid)).rejects.toThrow();
 }
 await expect(saveTeam(vacant,{...t,version:4})).rejects.toThrow('Conflict');
 expect((await saveTeam(vacant,t)).roster).toEqual(vacant);
});
it('032 refuses stale confirmations, releases only referenced seats once and preserves copies',async()=>{
 const p=await player(),q=await player('Second');
 const a=await saveTeam({...vacant,Top:p.id,Mid:q.id}),b=await saveTeam({...vacant,Mid:p.id});
 const drop=(versions:unknown,uid=ids[0],v=1)=>as(uid,'select delete_scout_player($1,$2,$3)',[p.id,v,versions]);
 const first={[a.id]:1,[b.id]:1};
 await expect(drop({[a.id]:1})).rejects.toThrow('Conflict');
 await expect(drop(first,ids[1])).rejects.toThrow('Conflict');
 await expect(drop(first,ids[2])).rejects.toThrow('Sign in');
 await expect(drop(first,ids[0],0)).rejects.toThrow('Conflict');
 await saveTeam({...b.roster,Jungle:q.id},b);
 await expect(drop(first)).rejects.toThrow('Conflict');
 const r=await load(await room(),p);
 await drop({...first,[b.id]:2});
 const teams=(await db.query<ScoutTeam>('select * from scout_teams')).rows;
 expect(teams.find(t=>t.id===a.id)).toMatchObject({version:2,roster:{...vacant,Mid:q.id}});
 expect(teams.find(t=>t.id===b.id)).toMatchObject({version:3,roster:{...vacant,Jungle:q.id}});
 expect((await db.query<Room>('select * from rooms where id=$1',[r.id])).rows[0].state).toEqual(r.state);
 await expect(saveTeam(a.roster,a)).rejects.toThrow('not found');
});
it('032 blocks legacy partial imports, empty teams, stale versions, Ranked enemy and private helper access',async()=>{
 const p=await player(),t=await saveTeam(vacant),r=await load(await room(),p,'Top','enemy');
 const apply=(team:ScoutTeam,room=r,v=team.version,uid=ids[0])=>as<{r:Room}>(uid,"select import_scouting($1,'enemy',null,null,$2,$3,$4) r",[room.id,team.id,room.version,v]);
 await expect(apply(t)).rejects.toThrow('No players');
 const u=await saveTeam({...vacant,Mid:p.id},t);
 await expect(apply(t)).rejects.toThrow('Conflict');
 await expect(apply(u,r,u.version,ids[1])).rejects.toThrow('not found');
 await expect(apply(u,await room('ranked'))).rejects.toThrow('Invalid team');
 await expect(as(ids[0],"select import_scouting($1,'enemy',null,null,$2,$3)",[r.id,u.id,r.version])).rejects.toThrow('Reload');
 await expect(as(ids[0],"select apply_scouting_snapshot($1,'enemy',null,null,$2,$3)",[r.id,u.id,r.version])).rejects.toThrow('permission denied');
 const next=(await apply(u)).r;
 expect(Object.keys(next.state.lineups!.enemy!)).toEqual(['Mid']);
 expect(next.state.rolePools?.enemy).toEqual({...emptyRolePools(),Mid:['103']});
 await expect(apply(u)).rejects.toThrow('Conflict');
});

// 033: use the actual grants, RLS and JWT identity of each simulated participant.
type SpaceView={code:string;owner:boolean;members:{id:string;self:boolean}[];players:ScoutPlayer[];teams:ScoutTeam[];leases:unknown[]};
async function rpc<T=string>(uid:string,name:string,...args:unknown[]){
 return (await as<{result:T}>(uid,'select public.scout_'+name+'('+args.map((_,i)=>'$'+(i+1)).join(',')+') result',args)).result;
}
const [alice,bob,guest,charlie]=ids;
const snap=(uid:string,id:string)=>rpc<SpaceView>(uid,'snapshot',id);
const manage=(uid:string,id:string|null,action:string,label:string|null=null,person:string|null=null,counts:number[]|null=null)=>rpc(uid,'manage',id,action,label,person,counts?JSON.stringify(counts):null);
const createSpace=()=>manage(alice,null,'create','PolyLAN');
const invite=async(id:string,uid=alice)=>{await manage(uid,id,'invite');return (await snap(uid,id)).code;};
const joinSpace=(uid:string,code:string)=>rpc(uid,'invitation',code,true);
const writeShared=<T extends ScoutPlayer|ScoutTeam>(uid:string,id:string,item:T,ticket:string|null=null,remove=false,affected={})=>
 rpc<T>(uid,'write',id,'roster' in item?'team':'player',item,ticket,remove,affected);
const editShared=(uid:string,id:string,item:ScoutPlayer|ScoutTeam,action='acquire',ticket:string|null=null)=>
 rpc(uid,'edit',id,'roster' in item?'team':'player',item.id,item.version,action,ticket);
const scout=(name:string):ScoutPlayer=>({name,id:'',main_role:'Top',rank:'Master',version:0,role_pools:{...emptyRolePools(),Top:['58'],Jungle:['64']}});
const squad=():ScoutTeam=>({id:'',name:'Rivals',roster:{...vacant},version:0});
it('033 competition: independent editors, room snapshots, fresh analysis source and removal',async()=>{
 await db.query('update auth.users set is_anonymous=false,email_confirmed_at=now() where id=$1',[charlie]);
 const id=await createSpace(),code=await invite(id);
 await joinSpace(bob,code);await joinSpace(charlie,code);await joinSpace(bob,code);
 expect((await snap(bob,id)).members).toHaveLength(3);
 expect((await snap(bob,id)).code).toBeUndefined();
 let t=await writeShared(bob,id,squad());
 let p=await writeShared(alice,id,scout('Top'));
 const q=await writeShared(charlie,id,scout('Jungle'));
 const teamLease=await editShared(bob,id,t),lease=await editShared(alice,id,p);
 await expect(editShared(charlie,id,p)).rejects.toThrow('unavailable');
 await expect(editShared(alice,id,p)).rejects.toThrow('unavailable');
 await expect(writeShared(bob,id,p,lease)).rejects.toThrow('unavailable');
 t=await writeShared(bob,id,{...t,roster:{...vacant,Top:p.id,Jungle:q.id}},teamLease);
 p=await writeShared(alice,id,{...p,name:'Updated'},lease);
 expect((await snap(bob,id)).players.find(i=>i.id===p.id)?.name).toBe('Updated');
 const state=initialState(bob,'Bob','tournament');
 const r=(await as<{r:Room}>(bob,'select create_room($1,$2) r',[state,'a'.repeat(72)])).r;
 const load=(uid:string)=>rpc<Room>(uid,'import',id,r.id,'enemy',null,null,t.id,r.version,t.version);
 await expect(load(alice)).rejects.toThrow('host');
 const locked=await editShared(charlie,id,p);
 const imported=await load(bob);
 p=await writeShared(charlie,id,{...p,name:'New'},locked);
 expect(imported.state.lineups?.enemy?.Top?.name).toBe('Updated');
 expect((await snap(charlie,id)).players.find(i=>i.id===p.id)?.name).toBe('New');
 const view=await snap(bob,id);
 await editShared(bob,id,t);
 await manage(alice,id,'remove',null,view.members.find(m=>m.self)!.id);
 await expect(snap(bob,id)).rejects.toThrow('access lost');
 await expect(load(bob)).rejects.toThrow('access lost');
 await expect(joinSpace(bob,code)).rejects.toThrow('unavailable');
 const after=await snap(alice,id);
 expect(after.leases).toEqual([]);expect(after.players).toHaveLength(2);expect(after.teams).toHaveLength(1);
 expect((await db.query<Room>('select * from rooms where id=$1',[r.id])).rows[0].state).toEqual(imported.state);
});
it('033 invitation lifecycle, owner transfer, private isolation, delete and leave',async()=>{
 const id=await createSpace(),code=await invite(id);
 expect(await rpc(guest,'invitation',code,false)).toEqual({name:'PolyLAN',joined:false,id:null});
 await expect(joinSpace(guest,code)).rejects.toThrow('Sign in');
 await expect(snap(bob,id)).rejects.toThrow('access lost');
 await db.query("update scout_libraries set expires=now()-interval '1 hour' where id=$1",[id]);
 await expect(joinSpace(bob,code)).rejects.toThrow('expired');
 const next=await invite(id);await joinSpace(bob,next);
 await manage(alice,id,'revoke');await expect(joinSpace(bob,next)).rejects.toThrow('unavailable');
 const handle=(await snap(bob,id)).members.find(m=>m.self)!.id;
 for(const action of ['rename','invite','revoke','transfer','remove','delete'])await expect(manage(bob,id,action)).rejects.toThrow('Owner only');
 await expect(manage(alice,id,'leave')).rejects.toThrow('Transfer');
 await expect(as(bob,'select * from scout_members')).rejects.toThrow('permission denied');
 await manage(alice,id,'transfer',null,handle);expect((await snap(alice,id)).owner).toBe(false);
 await manage(bob,id,'rename','Flex');await manage(alice,id,'leave');
 await expect(manage(bob,id,'delete','Flex',null,[1,0])).rejects.toThrow('counts');
 await manage(bob,id,'delete','Flex',null,[0,0]);await expect(snap(bob,id)).rejects.toThrow('access lost');
});
it('033 scopes references and copies, checks versions, team leases and expiration before atomic deletion',async()=>{
 const id=await createSpace(),other=await createSpace(),privatePlayer=await player();
 await joinSpace(bob,await invite(id));
 await rpc(alice,'copy',null,id,privatePlayer.id,1);
 const p=(await snap(bob,id)).players[0];expect(p.id).not.toBe(privatePlayer.id);
 await expect(rpc(alice,'copy',id,null,p.id,1)).rejects.toThrow('Duplicate');
 await rpc(bob,'copy',id,null,p.id,1);
 await expect(rpc(bob,'copy',id,other,p.id,1)).rejects.toThrow('access lost');
 await rpc(alice,'copy',id,other,p.id,1);
 expect((await as<{n:number}>(alice,'select count(*)::int n from scout_players')).n).toBe(1);
 await expect(saveTeam({...vacant,Top:p.id})).rejects.toThrow('not found');
 for(const Top of [privatePlayer.id,(await snap(alice,other)).players[0].id])
  await expect(writeShared(alice,id,{...squad(),roster:{...vacant,Top}})).rejects.toThrow('different');
 const t=await writeShared(alice,id,{...squad(),roster:{...vacant,Top:p.id}});
 const token=await editShared(bob,id,p);
 await editShared(bob,id,p,'renew',token);
 const tt=await editShared(alice,id,t);
 await expect(writeShared(bob,id,p,token,true)).rejects.toThrow('assignments');
 await expect(writeShared(bob,id,p,token,true,{[t.id]:1})).rejects.toThrow('being edited');
 await editShared(alice,id,t,'release',tt);
 await db.exec("update scout_leases set deadline=now()-interval '1 second'");
 await expect(writeShared(bob,id,p,token)).rejects.toThrow('unavailable');
 const renewed=await editShared(alice,id,p);
 await writeShared(alice,id,p,renewed,true,{[t.id]:1});
 await expect(editShared(bob,id,t)).rejects.toThrow('Conflict');
 expect((await snap(bob,id)).teams[0]).toMatchObject({version:2,roster:vacant});
 expect((await snap(alice,other)).players).toHaveLength(1);
});
it('033 rejects outsiders, obsolete tickets, concurrent edits and writes after removal',async()=>{
 const id=await createSpace(),code=await invite(id);
 const p=await writeShared(alice,id,scout('Solo'));
 await expect(writeShared(bob,id,scout('Outsider'))).rejects.toThrow('access lost');
 await expect(editShared(bob,id,p)).rejects.toThrow('access lost');
 await expect(rpc(bob,'copy',id,null,p.id,1)).rejects.toThrow('access lost');
 await joinSpace(bob,code);
 const first=await editShared(bob,id,p);
 await editShared(bob,id,p,'release',first);
 const second=await editShared(bob,id,p);
 await expect(writeShared(bob,id,p,first)).rejects.toThrow('unavailable');
 const saved=await writeShared(bob,id,p,second);
 await expect(editShared(alice,id,p)).rejects.toThrow('Conflict');
 const ticket=await editShared(bob,id,saved);
 const me=(await snap(bob,id)).members.find(m=>m.self)!;
 await manage(alice,id,'remove',null,me.id);
 await expect(writeShared(bob,id,saved,ticket)).rejects.toThrow('access lost');
 const after=await snap(alice,id);
 expect(after.leases).toEqual([]);
 expect(after.players).toMatchObject([{version:2,updated_by:null}]);
 await expect(as(alice,'select scout_access($1)',[id])).rejects.toThrow('permission denied');
 await expect(as(alice,'select * from scout_leases')).rejects.toThrow('permission denied');
 await db.exec('savepoint owner_delete');
 await expect(db.query('delete from auth.users where id=$1',[alice])).rejects.toThrow('foreign key');
 await db.exec('rollback to owner_delete');
});
it('033 refuses empty teams and Ranked enemy, checks both versions, and keeps imports on library deletion',async()=>{
 const id=await createSpace(),p=await writeShared(alice,id,scout('Scout')),t=await writeShared(alice,id,squad());
 const r=await room();
 const apply=(before:Room,version:number,team=false)=>rpc<Room>(alice,'import',id,before.id,'enemy',team?null:'Top',team?null:p.id,team?t.id:null,before.version,version);
 await expect(apply(r,1,true)).rejects.toThrow('No players');
 await expect(apply(r,0)).rejects.toThrow('Player changed');
 await expect(apply(await room('ranked'),1)).rejects.toThrow('Invalid team');
 const loaded=await apply(r,1);
 await expect(apply(r,1)).rejects.toThrow('Conflict');
 await manage(alice,id,'delete','PolyLAN',null,[1,1]);
 expect((await db.query<Room>('select * from rooms where id=$1',[r.id])).rows[0].state).toEqual(loaded.state);
});

// 034: individual grants and mixed teams. Old RPCs stay active during rollout.
type LinkedView=SpaceView & {links:LinkedPlayer[];revision:number};
const linkedView=(user:string,id:string,known:number|null=null)=>rpc<LinkedView>(user,'linked_snapshot',id,known);
const consent=(user:string,id:string,previous:string|null=null)=>rpc(user,'consent',id,!previous,previous);
const personal=(user:string,name='Bob',version=0,pools={},role:Role|null=null,rank:string|null=null)=>
 as(user,'select save_my_player_profile($1,$2,$3,$4,$5)',[name,pools,version,role,rank]);
const mixed=(id:string,t:ScoutTeam,lease:string|null=null)=>rpc<ScoutTeam>(alice,'save_team',id,t,lease,false);
async function sharedProfile(){
 const id=await createSpace();await joinSpace(bob,await invite(id));
 await personal(bob);
 expect((await linkedView(alice,id)).links).toEqual([]);
 await consent(bob,id);
 const link=(await linkedView(alice,id)).links[0];
 return {id,link};
}
it('034 projects only gameplay for members, not account data, across independent grants',async()=>{
 const {id,link}=await sharedProfile(),other=await createSpace();
 expect(link).toEqual({id:expect.stringMatching(/^profile:/),library_id:id,kind:'linked',self:false,name:'Bob',version:1,rank:null,main_role:null,role_pools:emptyRolePools()});
 expect((await linkedView(bob,id)).links[0].self).toBe(true);
 await expect(linkedView(guest,id)).rejects.toThrow('access lost');
 await expect(consent(guest,id)).rejects.toThrow('Sign in');
 await expect(consent(bob,other)).rejects.toThrow('access lost');
 await expect(as(alice,'select * from scout_links')).rejects.toThrow('permission denied');
 await expect(as(alice,"select write_scout_record($1,'team','{}')",[id])).rejects.toThrow('permission denied');
 expect(await as(alice,'select * from user_profiles where user_id=$1',[bob])).toBeUndefined();
 await expect(consent(alice,id,link.id)).rejects.toThrow('Sharing changed');
 await expect(rpc(alice,'copy',id,null,link.id.slice(8),1)).rejects.toThrow();
 await expect(rpc(alice,'edit',id,'player',link.id.slice(8),1,'acquire')).rejects.toThrow();
 await expect(rpc(alice,'write',id,'player',{...link,id:''})).rejects.toThrow('read only');
 await joinSpace(bob,await invite(other));expect((await linkedView(bob,other)).links).toEqual([]);
 await consent(bob,other);await consent(bob,id);
 expect((await linkedView(bob,id)).links).toHaveLength(1);
 const ref=(await linkedView(alice,other)).links[0].id;
 expect(ref).not.toBe(link.id);
 await expect(mixed(other,{...squad(),roster:{...vacant,Top:link.id}})).rejects.toThrow('no longer');
 await consent(bob,id,link.id);
 expect(await rpc(bob,'permissions')).toEqual([{id:other,name:'PolyLAN',ref,teams:[]}]);
 expect(await rpc(alice,'permissions')).toEqual([]);
 await manage(alice,other,'delete','PolyLAN',null,[0,0]);
 expect(await rpc(bob,'permissions')).toEqual([]);
 expect(await as(bob,'select display_name from user_profiles')).toEqual({display_name:'Bob'});
});
it('034 refreshes profile saves without rewriting teams, snapshots assigned pools, rejects stale imports',async()=>{
 const {id,link}=await sharedProfile();
 const homonym=await writeShared(alice,id,scout('Bob'));
 const roster={...vacant,Mid:link.id,Top:homonym.id};
 await expect(mixed(id,{...squad(),roster:{...roster,ADC:link.id}})).rejects.toThrow();
 const t=await mixed(id,{...squad(),roster});
 const r=await room();
 const single=(x:Room,v:number)=>rpc<Room>(alice,'import_mixed',id,x.id,'enemy','Mid',link.id,null,x.version,v);
 const first=await single(r,1);
 expect(first.state.lineups!.enemy!.Mid?.main_role).toBeNull();
 const before=await linkedView(alice,id);
 await personal(bob,'New Bob',1,{Top:['86']},'Top','Master');
 await as(bob,"select save_my_role_pool('Mid','[\"103\"]',2)");
 const fresh=await linkedView(alice,id,before.revision);
 expect(fresh.teams).toBeUndefined();
 expect(fresh.links[0]).toMatchObject({name:'New Bob',main_role:'Top',rank:'Master',version:3,role_pools:{Mid:['103']}});
 await expect(single(first,1)).rejects.toThrow('changed');
 const apply=(x:Room)=>rpc<Room>(alice,'import_mixed',id,x.id,'ally',null,null,t.id,x.version,t.version);
 const imported=await apply(first);
 expect(imported.state.rolePools?.ally?.Mid).toEqual(['103']);
 expect(imported.state.lineups?.ally?.Mid?.rank).toBe('Master');
 expect(imported.state.lineups?.enemy?.Mid?.name).toBe('Bob');
 expect(JSON.stringify(imported.state.lineups)).not.toContain(bob);
 await consent(bob,id,link.id);
 await expect(apply(imported)).rejects.toThrow('changed');
 await expect(single(imported,3)).rejects.toThrow('unavailable');
 expect((await db.query<Room>('select * from rooms where id=$1',[r.id])).rows[0].state).toEqual(imported.state);
});
it.each(['leave','remove','withdraw'])('034 %s clears only affected positions despite an active lease',async(action)=>{
 const {id,link}=await sharedProfile();
 await personal(alice,'Alice');await consent(alice,id);
 const self=(await linkedView(alice,id)).links.find(p=>p.self)!;
 const roster={...vacant,Top:self.id,Jungle:link.id};
 const t=await mixed(id,{...squad(),roster});
 const other=await mixed(id,{...squad(),roster:{...vacant,Mid:link.id}});
 const ticket=await editShared(alice,id,t);
 await expect(writeShared(alice,id,{...t,roster:vacant},ticket)).rejects.toThrow('Reload');
 if(action==='withdraw')await consent(bob,id,link.id);
 else{
 const handle=(await snap(bob,id)).members.find(m=>m.self)!.id;
 await manage(action==='leave'?bob:alice,id,action,null,handle);
 await joinSpace(bob,await invite(id));
 }
 const after=await linkedView(alice,id);
 expect(after.links).toEqual([self]);expect(after.leases).toEqual([]);
 expect(after.teams.find(x=>x.id===t.id)).toMatchObject({version:2,roster:{...roster,Jungle:null}});
 expect(after.teams.find(x=>x.id===other.id)?.roster).toEqual(vacant);
 await consent(bob,id);
 await expect(mixed(id,t,ticket)).rejects.toThrow('no longer');
 await expect(mixed(id,{...t,roster:vacant},ticket)).rejects.toThrow();
 expect((await linkedView(alice,id)).teams).toEqual(after.teams);
});
it('034 Charlie imports Jungle, Alice analyses later pools, Bob revokes and returns without restoring his seat',async()=>{
 const {id,link}=await sharedProfile();
 await db.query('update auth.users set is_anonymous=false,email_confirmed_at=now() where id=$1',[charlie]);
 await joinSpace(charlie,await invite(id));
 const p=await writeShared(alice,id,scout('Shadow')),q=await writeShared(alice,id,scout('Wolf'));
 const t=await mixed(id,{...squad(),roster:{...vacant,Top:p.id,Jungle:link.id,Support:q.id}});
 await personal(bob,'Bob',1,{Jungle:['64'],Mid:['103']});
 const state=initialState(charlie,'Charlie','tournament');
 const r=(await as<{r:Room}>(charlie,'select create_room($1,$2) r',[state,'a'.repeat(72)])).r;
 const load=(uid:string)=>rpc<Room>(uid,'import_mixed',id,r.id,'ally',null,null,t.id,r.version,t.version);
 await expect(load(alice)).rejects.toThrow('host');
 await expect(rpc(charlie,'import',id,r.id,'ally',null,null,t.id,r.version,t.version)).rejects.toThrow();
 const imported=await load(charlie);
 await personal(bob,'Bob',2,{Jungle:['64','59'],Mid:['103']},'Mid','Master');
 const view=await linkedView(alice,id);
 const analysis=importAnalysisTeam(view.teams[0],[...view.players,...view.links]);
 const solo=importAnalysisPlayer(emptyAnalysisTeam(),'ADC',view.links[0]);
 expect(solo.seats.ADC.player?.pools.ADC).toEqual([]);
 expect(solo.seats.ADC.player?.pools.Mid).toEqual(['103']);
 expect(analysis.seats.ADC.player).toBeUndefined();
 expect(view.teams[0].version).toBe(t.version);
 await consent(bob,id,link.id);
 await consent(bob,id);
 const after=await linkedView(alice,id);
 expect(after.teams[0].roster.Jungle).toBeNull();
 expect(after.links[0].id).not.toBe(link.id);
 const updated=await mixed(id,{...after.teams[0],roster:{...t.roster,Jungle:after.links[0].id}},await editShared(alice,id,after.teams[0]));
 expect(updated.roster.Jungle).toBe(after.links[0].id);
 expect(analysis.seats.Jungle.player?.pools.Jungle).toEqual(['64','59']);
 expect(imported.state.rolePools?.ally?.Jungle).toEqual(['64']);
 expect((await db.query<Room>('select * from rooms where id=$1',[r.id])).rows[0].state).toEqual(imported.state);
});
