import {PGlite} from '@electric-sql/pglite';
import {readFileSync,readdirSync} from 'node:fs';
import {beforeAll,afterAll,beforeEach,afterEach,it,expect} from 'vitest';
import {initialState} from '../src/data/provider';
import {ROLES,type Room,type Role,type ScoutPlayer,type ScoutTeam} from '../src/domain/types';
import {emptyRolePools,importProfiles} from '../src/domain/scouting';
import {rolePool,setRolePool,reconcileRolePools,addRoleCandidate} from '../src/domain/rolePools';
import {startDraft} from '../src/domain/progression';
const ids=['00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000002','00000000-0000-4000-8000-000000000003'];let db:PGlite;
async function as<T>(uid:string,sql:string,args:unknown[]=[]){await db.exec('savepoint actor');await db.exec(`set role authenticated;set request.jwt.claim.sub='${uid}'`);try{return(await db.query<T>(sql,args)).rows[0];}catch(e){await db.exec('rollback to actor');throw e;}finally{await db.exec('reset role;release actor');}}
const save=async(r:Room,s:Room['state'],uid=ids[0])=>(await as<{r:Room}>(uid,'select public.save_room($1,$2,$3::jsonb) r',[r.id,r.version,JSON.stringify(s)])).r;
const player=async(name='Scout',uid=ids[0],role:Role='Top')=>(await as<{p:ScoutPlayer}>(uid,'select public.save_scout_player(null,$1,$2,$3,$4::jsonb,0) p',[name,role,'Diamond III',JSON.stringify({...emptyRolePools(),Top:['58','164'],Mid:['103']})])).p;
async function room(mode='tournament'){const s=initialState(ids[0],'Host',mode as 'tournament');return(await as<{r:Room}>(ids[0],'select public.create_room($1::jsonb,$2) r',[JSON.stringify(s),'a'.repeat(72)])).r;}
const load=async(r:Room,p:ScoutPlayer|null,role:Role='Top',team='ally',uid=ids[0])=>(await as<{r:Room}>(uid,'select public.import_scouting($1,$2,$3,$4,null,$5) r',[r.id,team,role,p?.id??null,r.version])).r;
beforeAll(async()=>{db=new PGlite();await db.exec("create role anon;create role authenticated;create role service_role;create schema auth;create table auth.users(id uuid primary key,is_anonymous boolean default true,email_confirmed_at timestamptz,email text,encrypted_password text,raw_user_meta_data jsonb);create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;grant usage on schema auth to authenticated;grant execute on function auth.uid() to authenticated;");for(const id of ids)await db.query('insert into auth.users(id) values($1)',[id]);for(const f of readdirSync('supabase/migrations').sort())await db.exec(readFileSync('supabase/migrations/'+f,'utf8'));await db.exec(`update auth.users set is_anonymous=false,email_confirmed_at=now() where id in ('${ids[0]}','${ids[1]}')`);},30000);
afterAll(()=>db.close());beforeEach(()=>db.exec('begin'));afterEach(()=>db.exec('rollback'));
it('keeps libraries private, validates rank/pools, rejects stale writes and anonymous edits',async()=>{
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
it('snapshots pools, preserves them on controller arrival/departure, and keeps edits separate from personal pools and source profiles',async()=>{
 const p=await player(),before=await room();let r=await load(before,p);expect(r.state).toEqual(importProfiles(before.state,'ally',{Top:p}));
 await db.query('insert into public.user_profiles(user_id,display_name,role_pools) values($1,$2,$3::jsonb)',[ids[0],'Host',JSON.stringify({...emptyRolePools(),Top:['86']})]);
 r=(await as<{r:Room}>(ids[0],'select public.claim_role($1,$2,$3) r',[r.id,'Top',r.version])).r;expect(rolePool(r.state,'ally','Top')).toEqual(['58','164']);
 r=(await as<{r:Room}>(ids[0],'select public.set_role_candidates($1,$2,$3,$4::jsonb,$5) r',[r.id,'ally','Top','["58","86"]',r.version])).r;
 expect(r.state.players[0].pool).toEqual(['86']);expect(rolePool(r.state,'ally','Top')).toEqual(['58','86']);
 expect((await as<{p:ScoutPlayer}>(ids[0],'select to_jsonb(p) p from public.scout_players p where id=$1',[p.id])).p.role_pools.Top).toEqual(['58','164']);
 await as(ids[0],'select public.save_scout_player($1,$2,$3,$4,$5::jsonb,$6)',[p.id,'Updated source','Top',p.rank,JSON.stringify({...p.role_pools,Top:['31']}),p.version]);
 expect(rolePool(r.state,'ally','Top')).toEqual(['58','86']);expect(r.state.lineups?.ally?.Top?.name).toBe('Scout');
 r=(await as<{r:Room}>(ids[0],'select public.claim_role($1,null,$2) r',[r.id,r.version])).r;expect(rolePool(r.state,'ally','Top')).toEqual(['58','86']);
 r=(await as<{r:Room}>(ids[0],'select public.claim_role($1,$2,$3) r',[r.id,'Top',r.version])).r;r=await save(r,startDraft(r.state));r=(await as<{r:Room}>(ids[0],'select public.control_draft($1,$2,$3) r',[r.id,r.version,'open'])).r;
 const expected=addRoleCandidate(r.state,'ally','Top','266',ids[0],true);r=(await as<{r:Room}>(ids[0],'select public.add_role_candidate($1,$2,$3,$4,$5) r',[r.id,'ally','Top','266',r.version])).r;
 expect(r.state).toEqual(expected);expect(rolePool(r.state,'ally','Top')).toEqual(['58','86','266']);expect(r.state.players[0].pool).toEqual(['86']);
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
it('preserves imported pools in the browser model when controllers move, without retaining abandoned personal pools',()=>{
 const p={id:'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',name:'Scout',main_role:'Top' as const,rank:null,role_pools:{...emptyRolePools(),Top:['58']},version:1};
 const before=importProfiles(initialState('p','P','tournament'),'ally',{Top:p});before.players[0].role='Top';before.players[0].pool=['86'];
 const next=structuredClone(before);next.players[0].role='Mid';const moved=reconcileRolePools(before,next);
 expect(rolePool(moved,'ally','Top')).toEqual(['58']);expect(rolePool(setRolePool(before,'ally','Top',['164']),'ally','Top')).toEqual(['164']);expect(before.players[0].pool).toEqual(['86']);
});
