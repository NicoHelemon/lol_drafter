import {addRoleCandidate} from './legacyCandidate';
import {PGlite} from '@electric-sql/pglite';
import {readFileSync,readdirSync} from 'node:fs';
import {beforeAll,afterAll,beforeEach,afterEach,it,expect} from 'vitest';
import {initialState} from '../src/data/provider';
import {directPick,rolePool} from '../src/domain/rolePools';
import {isRankedEnemy,advanceDraft,startDraft,stage,teamFor} from '../src/domain/progression';
import type {Room,State,Role,Team,DraftMode} from '../src/domain/types';
const ids=['00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000002','00000000-0000-4000-8000-000000000003'];
let db:PGlite;
async function as<T>(uid:string,sql:string,args:unknown[]=[]){await db.exec('savepoint actor');await db.exec(`set role authenticated;set request.jwt.claim.sub='${uid}'`);try{return(await db.query<T>(sql,args)).rows[0];}catch(e){await db.exec('rollback to actor');throw e;}finally{await db.exec('reset role;release actor');}}
const save=async(r:Room,s:State,uid=ids[0])=>(await as<{r:Room}>(uid,'select public.save_room($1,$2,$3::jsonb) r',[r.id,r.version,JSON.stringify(s)])).r;
const control=async(r:Room,a:string)=>(await as<{r:Room}>(ids[0],'select public.control_draft($1,$2,$3) r',[r.id,r.version,a])).r;
async function room(open=false,mode:DraftMode='ranked'){
 let r=(await as<{r:Room}>(ids[0],'select public.create_room($1::jsonb,$2) r',[JSON.stringify(initialState(ids[0],'Host',mode)),'a'.repeat(72)])).r;
 r=(await as<{r:Room}>(ids[1],'select public.join_room($1,$2,$3) r',[r.slug,'a'.repeat(72),'Mid'])).r;
 r=(await as<{r:Room}>(ids[0],'select public.claim_role($1,$2,$3) r',[r.id,'Top',r.version])).r;
 r=(await as<{r:Room}>(ids[1],'select public.claim_role($1,$2,$3) r',[r.id,'Mid',r.version])).r;
 if(open){r=await startOpen(r);}return r;
}
async function add(r:Room,team:Team,role:Role,id:string,uid=ids[0]){
 const expected=addRoleCandidate(r.state,team,role,id,uid,r.host_id===uid);
 const next=isRankedEnemy(r.state,team)?await save(r,expected,uid):
  (await as<{r:Room}>(uid,'select public.add_role_candidate($1,$2,$3,$4,$5) r',[r.id,team,role,id,r.version])).r;
 expect(next.state).toEqual(expected);return next;
}

async function startOpen(r:Room){r=(await as<{r:Room}>(ids[0],'select public.set_lobby_mode($1,$2,$3) r',[r.id,r.version,'open'])).r;return save(r,startDraft(r.state));}
beforeAll(async()=>{
 db=new PGlite();await db.exec("create role anon;create role authenticated;create role service_role;create schema auth;create table auth.users(id uuid primary key,is_anonymous boolean default true,email_confirmed_at timestamptz,email text,encrypted_password text,raw_user_meta_data jsonb);create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;grant usage on schema auth to authenticated;grant execute on function auth.uid() to authenticated;");
 for(const id of ids)await db.query('insert into auth.users(id) values($1)',[id]);
 for(const f of readdirSync('supabase/migrations').sort())await db.exec(readFileSync('supabase/migrations/'+f,'utf8'));
},30000);
afterAll(()=>db.close());beforeEach(()=>db.exec('begin'));afterEach(()=>db.exec('rollback'));
it('adds and selects atomically, replaces with the last addition and preserves pool-only removal',async()=>{
 let r=await room(true);const version=r.version;
 r=await add(r,'ally','Top','58');expect(r.version).toBe(version+1);expect(r.state.picks.ally).toEqual([{championId:'58',role:'Top'}]);
 r=await add(r,'ally','Top','164');expect(rolePool(r.state,'ally','Top')).toEqual(['58','164']);expect(r.state.picks.ally).toEqual([{championId:'164',role:'Top'}]);
 const repeated=await add(r,'ally','Top','58');expect(repeated.version).toBe(r.version);expect(repeated.state.picks).toEqual(r.state.picks);
 r=await control(r,'undo');expect(r.state.picks.ally).toEqual([{championId:'58',role:'Top'}]);expect(rolePool(r.state,'ally','Top')).toEqual(['58','164']);
 r=await control(r,'redo');expect(r.state.picks.ally[0].championId).toBe('164');
 r=(await as<{r:Room}>(ids[0],'select public.set_role_candidates($1,$2,$3,$4::jsonb,$5) r',[r.id,'ally','Top','["58"]',r.version])).r;
 expect(r.state.picks.ally[0].championId).toBe('164');
});
it('keeps lobby edits pool-only and respects the owner, other owners and host override in live draft',async()=>{
 let r=await add(await room(),'ally','Top','58');expect(r.state.picks.ally).toEqual([]);
 r=await startOpen(r);
 r=await add(r,'ally','Top','164',ids[1]);expect(r.state.picks.ally).toEqual([]);
 r=await add(r,'ally','Mid','103',ids[1]);expect(r.state.picks.ally).toContainEqual({role:'Mid',championId:'103'});
 r=await add(r,'ally','Mid','84');expect(r.state.picks.ally).toContainEqual({role:'Mid',championId:'84'});
 r=await add(r,'enemy','Top','122',ids[1]);expect(r.state.picks.enemy).toContainEqual({role:'Top',championId:'122'});
});
it('adds out-of-turn candidates without picking, automatically completes active and grouped turns, and keeps confirmed picks locked',async()=>{
 let r=await room();r=await save(r,startDraft(r.state));
 r=await add(r,'ally','Top','58');expect(r.state.picks.ally).toEqual([]);expect(r.state.draftStep??0).toBe(0);
 r=await save(r,advanceDraft(r.state));
 r=await add(r,'enemy','Top','122');expect(r.state.picks.enemy).toEqual([]);
 r=await add(r,'ally','Top','164');expect(r.state.draftStep).toBe(2);expect(r.state.picks.ally).toEqual([{championId:'164',role:'Top'}]);
 r=await add(r,'ally','Top','86');expect(r.state.picks.ally[0].championId).toBe('164');expect(r.state.draftStep).toBe(2);
 r=await add(r,'enemy','Top','266');expect(r.state.draftStep).toBe(2);
 r=await add(r,'enemy','Mid','7');expect(r.state.draftStep).toBe(3);expect(r.state.picks.enemy).toHaveLength(2);
 r=await control(r,'undo');expect(r.state.draftStep).toBe(2);expect(r.state.picks.enemy).toHaveLength(1);
 r=await control(r,'redo');expect(r.state.draftStep).toBe(3);expect(r.state.picks.enemy).toHaveLength(2);
});
it('keeps unavailable champions as candidates without stealing picks and rejects observers, outsiders and stale additions',async()=>{
 let r=await room(true);r=await add(r,'ally','Top','58');
 r=await add(r,'enemy','Top','58');expect(rolePool(r.state,'enemy','Top')).toEqual(['58']);expect(r.state.picks.enemy).toEqual([]);
 r=await save(r,{...r.state,bans:{...r.state.bans,enemy:['103',null,null,null,null]}});
 r=await add(r,'ally','Mid','103',ids[1]);expect(r.state.picks.ally).toEqual([{role:'Top',championId:'58'}]);
 await expect(as(ids[2],'select public.add_role_candidate($1,$2,$3,$4,$5)',[r.id,'ally','Mid','84',r.version])).rejects.toThrow('Access denied');
 await expect(as(ids[1],'select public.add_role_candidate($1,$2,$3,$4,$5)',[r.id,'ally','Mid','84',r.version-1])).rejects.toThrow('Conflict');
 r=(await as<{r:Room}>(ids[2],'select public.join_room($1,$2,$3) r',[r.slug,'a'.repeat(72),'Observer'])).r;
 await expect(as(ids[2],'select public.add_role_candidate($1,$2,$3,$4,$5)',[r.id,'ally','Mid','84',r.version])).rejects.toThrow('Take a role');
 const rights=(await db.query<{ok:boolean}>("select has_function_privilege('anon','public.add_role_candidate(uuid,text,text,text,integer)','execute') ok")).rows[0];expect(rights.ok).toBe(false);
});

for(const side of ['blue','red'] as const)it(`completes tournament pick groups on allied ${side} without bypassing bans`,async()=>{
 let r=await room(false,'tournament');r=await save(r,{...r.state,side});r=await save(r,startDraft(r.state));let serial=200;
 while(stage(r.state)){
  const st=stage(r.state)!;
  if(st.kind!=='pick'){r=await save(r,advanceDraft(r.state));continue;}
  const team=teamFor(r.state,st.side!),free=(['Top','Jungle','Mid','ADC','Support'] as Role[]).filter(role=>!r.state.picks[team].some(p=>p.role===role));
  for(let i=0;i<st.count;i++)r=await add(r,team,free[i],String(serial++));
 }
 expect(r.state.picks.ally).toHaveLength(5);expect(r.state.picks.enemy).toHaveLength(5);
});

// UX-6B uses the pool-only RPC and one optimistic save for each direct choice.
// Keep the legacy 027 cases above for already-open browser sessions.
it('keeps explicit edits outside pick history, replaces atomically and rejects stale writes or another owner',async()=>{
 const pool=async(r:Room,values:string[])=>(await as<{r:Room}>(ids[0],'select public.set_role_candidates($1,$2,$3,$4::jsonb,$5) r',[r.id,'ally','Top',JSON.stringify(values),r.version])).r;
 const before=await room(true);
 let r=await pool(before,['58']);
 expect(r.state.picks.ally).toEqual([]);
 const choose=(id:string,old:string|null)=>directPick(r.state,'ally','Top',id,ids[0],true,false,old);
 const first=choose('58',null);
 await expect(save(before,first)).rejects.toThrow(/conflict/i);
 await expect(save(r,first,ids[1])).rejects.toThrow();
 r=await save(r,first);
 r=await pool(r,[]);
 expect(r.state.picks.ally[0].championId).toBe('58');
 expect(choose('58','58')).toBe(r.state);
 expect(()=>choose('516',null)).toThrow(/changed/);
 expect(()=>choose('99999','58')).toThrow(/Invalid/);
 expect(()=>directPick(r.state,'ally','Top','516',ids[0],true,true,'58')).toThrow(/locked/);
 expect(()=>directPick(r.state,'enemy','Top','58',ids[0],true,false,null)).toThrow(/used/);
 r=await save(r,choose('516','58'));
 expect(r.state.picks.ally).toEqual([{role:'Top',championId:'516'}]);
 r=await control(r,'undo');
 expect(r.state.picks.ally[0].championId).toBe('58');
 expect(rolePool(r.state,'ally','Top')).toEqual([]);
 r=await control(r,'redo');
 expect(r.state.picks.ally[0].championId).toBe('516');
});
for(const mode of ['ranked','tournament'] as const)it('validates direct single and grouped picks in '+mode,async()=>{
 let r=await room(false,mode);
 r=await save(r,startDraft(r.state));
 while(stage(r.state)?.kind!=='pick')r=await save(r,advanceDraft(r.state));
 const step=r.state.draftStep!;
 const choose=(team:Team,role:Role,id:string)=>directPick(r.state,team,role,id,ids[0],true,false,null);
 expect(()=>choose('enemy','Support','164')).toThrow(/locked/);
 r=await save(r,choose('ally','Top','58'));
 expect(r.state.draftStep).toBe(step+1);
 expect(()=>directPick(r.state,'ally','Top','516',ids[0],true,false,'58')).toThrow(/locked/);
 r=await save(r,choose('enemy','Support','164'));
 expect(r.state.draftStep).toBe(step+1);
 r=await save(r,choose('enemy','Top','122'));
 expect(r.state.draftStep).toBe(step+2);
 expect(rolePool(r.state,'enemy','Support')).toEqual([]);
 r=await control(r,'undo');
 expect(r.state.draftStep).toBe(step+1);
 expect(r.state.picks.enemy).toHaveLength(1);
});
