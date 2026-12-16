import {PGlite} from '@electric-sql/pglite';
import {readFileSync,readdirSync} from 'node:fs';
import {beforeAll,afterAll,beforeEach,afterEach,it,expect} from 'vitest';
import {initialState} from '../src/data/provider';
import {selectLobbyMode,lobbyMode,startDraft,chooseBan,validateGuidedTransition} from '../src/domain/progression';
import {controlLocalDraft} from '../src/domain/draftHistory';
import type {Room,State} from '../src/domain/types';
const host='00000000-0000-4000-8000-000000000001',guest='00000000-0000-4000-8000-000000000002';let db:PGlite;
async function as<T>(uid:string,sql:string,args:unknown[]=[]){await db.exec('savepoint actor');await db.exec(`set role authenticated;set request.jwt.claim.sub='${uid}'`);try{return(await db.query<T>(sql,args)).rows[0];}catch(e){await db.exec('rollback to actor');throw e;}finally{await db.exec('reset role;release actor');}}
const save=async(r:Room,s:State)=>(await as<{r:Room}>(host,'select public.save_room($1,$2,$3::jsonb) r',[r.id,r.version,JSON.stringify(s)])).r;
const mode=async(r:Room,m:string,uid=host)=>(await as<{r:Room}>(uid,'select public.set_lobby_mode($1,$2,$3) r',[r.id,r.version,m])).r;
const control=async(r:Room,a:string)=>(await as<{r:Room}>(host,'select public.control_draft($1,$2,$3) r',[r.id,r.version,a])).r;
async function room(){return(await as<{r:Room}>(host,'select public.create_room($1::jsonb,$2) r',[JSON.stringify(initialState(host,'Host','ranked')),'a'.repeat(72)])).r;}
beforeAll(async()=>{db=new PGlite();await db.exec("create role anon;create role authenticated;create role service_role;create schema auth;create table auth.users(id uuid primary key,is_anonymous boolean default true,email_confirmed_at timestamptz,email text,encrypted_password text,raw_user_meta_data jsonb);create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;grant usage on schema auth to authenticated;grant execute on function auth.uid() to authenticated;");for(const id of [host,guest])await db.query('insert into auth.users(id) values($1)',[id]);for(const f of readdirSync('supabase/migrations').sort())await db.exec(readFileSync('supabase/migrations/'+f,'utf8'));},30000);
afterAll(()=>db.close());beforeEach(()=>db.exec('begin'));afterEach(()=>db.exec('rollback'));
it('selects three lobby presets and locks both format and free editing for the entire live draft',async()=>{
 let r=await room();r=(await as<{r:Room}>(guest,'select public.join_room($1,$2,$3) r',[r.slug,'a'.repeat(72),'Guest'])).r;
 await expect(mode(r,'open',guest)).rejects.toThrow('Only the host');await expect(mode(r,'bogus')).rejects.toThrow('Invalid draft mode');
 const stale=r;r=await mode(r,'tournament');await expect(mode(stale,'open')).rejects.toThrow('Conflict');
 r=await mode(r,'open');expect(lobbyMode(r.state)).toBe('open');expect(r.state.phase).toBe('setup');
 r=await save(r,startDraft(r.state));await expect(mode(r,'ranked')).rejects.toThrow('lobby');
 for(const action of ['open','guided'])await expect(control(r,action)).rejects.toThrow('Invalid draft control');
 await expect(save(r,{...r.state,openDraft:false})).rejects.toThrow('lobby');
 expect(()=>validateGuidedTransition(r.state,{...r.state,openDraft:false},true)).toThrow('lobby');
});
it('return to lobby clears only choices and history, preserving profile bindings and both teams pools',async()=>{
 let r=await room();r=await mode(r,'open');
 const s=structuredClone(r.state);s.rolePools={ally:{Top:['58']},enemy:{Mid:['103']}};s.lineups={enemy:{Mid:{id:'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',name:'Scout',main_role:'Mid',rank:'Diamond III'}}};
 r=await save(r,s);const preparation=structuredClone(r.state);r=await save(r,startDraft(r.state));
 const picked=structuredClone(r.state);picked.picks.ally=[{role:'Top',championId:'58'}];r=await save(r,picked);r=await control(r,'lobby');
 expect(r.state.phase).toBe('setup');expect(lobbyMode(r.state)).toBe('open');expect(r.state.picks).toEqual({ally:[],enemy:[]});expect(r.undo_count).toBe(0);expect(r.redo_count).toBe(0);
 for(const key of ['players','rolePools','lineups'] as const)expect(r.state[key]).toEqual(preparation[key]);
 r=await mode(r,'ranked');expect(r.state.rolePools).toEqual(preparation.rolePools);expect(r.state.lineups).toEqual(preparation.lineups);
 r=await mode(r,'tournament');r=await save(r,startDraft(r.state));r=await save(r,chooseBan(r.state,'ally',0,'122'));expect(r.state.draftStep).toBe(1);
});
it('rejects screenshots in guided mode and accepts one undoable import in Open mode',async()=>{
 let r=await room();r=await save(r,startDraft(r.state));const additions={picks:{ally:[{role:'Top',championId:'58'}],enemy:[]},bans:{ally:[],enemy:[]}};
 const apply=async()=>(await as<{r:Room}>(host,'select public.import_draft_screenshot($1,$2,$3::jsonb) r',[r.id,r.version,JSON.stringify(additions)])).r;
 await expect(apply()).rejects.toThrow('only available in Open draft');r=await control(r,'lobby');r=await mode(r,'open');r=await save(r,startDraft(r.state));r=await apply();expect(r.undo_count).toBe(1);r=await control(r,'undo');expect(r.state.picks.ally).toEqual([]);expect(lobbyMode(r.state)).toBe('open');r=await control(r,'redo');expect(r.state.picks.ally).toHaveLength(1);
 const local=controlLocalDraft({...r,draft_undo:[],draft_redo:[]},'lobby');expect(local.state.rolePools).toEqual(r.state.rolePools);expect(lobbyMode(selectLobbyMode(local.state,'ranked'))).toBe('ranked');
});
