import {PGlite} from '@electric-sql/pglite';
import {readFileSync,readdirSync} from 'node:fs';
import {beforeAll,afterAll,beforeEach,afterEach,it,expect} from 'vitest';
import {initialState} from '../src/data/provider';
import type {Pair} from '../src/domain/types';
let db:PGlite;
const sid='a'.repeat(64),later='b'.repeat(64);
const pairs:Pair[]=[
 {relation:'vs',candidateChampionId:'58',candidateRole:'Top',otherChampionId:'122',otherRole:'Top',delta2:0,games:1000},
 {relation:'with',candidateChampionId:'58',candidateRole:'Top',otherChampionId:'64',otherRole:'Jungle',delta2:2,games:2000},
 {relation:'vs',candidateChampionId:'122',candidateRole:'Top',otherChampionId:'58',otherRole:'Top',delta2:-1,games:3000},
 {relation:'vs',candidateChampionId:'350',candidateRole:'Top',otherChampionId:'122',otherRole:'Top',delta2:8,games:15},
];
const entries=[{championId:'58',role:'Top',lanePercent:50,pickPercent:10,games:10000},{championId:'122',role:'Top',lanePercent:99,pickPercent:10,games:10000},{championId:'350',role:'Top',lanePercent:1,pickPercent:.01,games:15}];
async function seed(id=sid,catalogue=true){
 const {pairs:_,...metadata}=initialState('p','P').dataset;
 await db.query('insert into public.statistics_snapshots(id,metadata) values($1,$2)',[id,JSON.stringify({...metadata,snapshotId:id})]);
 for(const candidate of ['58','122','350'])await db.query('insert into public.statistics_shards values($1,$2,$3)',[id,candidate+':Top',JSON.stringify(pairs.filter(p=>p.candidateChampionId===candidate))]);
 if(catalogue)await addCatalogue(id);
}
async function addCatalogue(id:string){await db.query('insert into public.statistics_role_catalogues values($1,$2)',[id,JSON.stringify({schemaVersion:1,source:'test',context:{},capturedAt:'2026-11-24T00:00:00Z',entries})]);}
async function ready(id=sid){await db.query('update public.statistics_snapshots set ready=true where id=$1',[id]);}
async function lookup(context:unknown,id=sid){return (await db.query<{pairs:Pair[]}>('select public.draft_reference_pairs($1,$2::jsonb) pairs',[id,JSON.stringify(context)])).rows[0].pairs;}
async function actor(role:string,fn:()=>Promise<unknown>){await db.exec('savepoint actor;set role '+role);try{return await fn();}catch(e){await db.exec('rollback to actor');throw e;}finally{await db.exec('reset role;release actor');}}
beforeAll(async()=>{
 db=new PGlite();await db.exec("create role anon;create role authenticated;create role service_role;create schema auth;create table auth.users(id uuid primary key,is_anonymous boolean default true,email_confirmed_at timestamptz,email text,encrypted_password text,raw_user_meta_data jsonb);create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;grant usage on schema auth to authenticated;grant execute on function auth.uid() to authenticated;");
 for(const f of readdirSync('supabase/migrations').sort())await db.exec(readFileSync('supabase/migrations/'+f,'utf8'));
},30000);
afterAll(()=>db.close());beforeEach(()=>db.exec('begin'));afterEach(()=>db.exec('rollback'));
it('builds the shared target lookup on publication and returns exactly the old query result, including raw zero and both relations',async()=>{
 await seed();expect((await db.query('select * from public.statistics_reference_shards')).rows).toHaveLength(0);await ready();
 const context=[{championId:'122',role:'Top'},{championId:'64',role:'Jungle'}];
 const actual=await actor('authenticated',()=>lookup(context)) as Pair[];
 const old=pairs.filter(p=>p.candidateChampionId!=='350'&&context.some(c=>c.championId===p.otherChampionId&&c.role===p.otherRole));
 expect(actual).toHaveLength(old.length);expect(actual).toEqual(expect.arrayContaining(old));expect(actual.some(p=>p.delta2===0)).toBe(true);
 expect(await lookup([...context,context[0]])).toHaveLength(old.length);expect(await lookup([])).toEqual([]);
 expect((await db.query<{n:number}>('select count(*)::int n from public.statistics_shards')).rows[0].n).toBe(3);
});
it('isolates snapshots and roles and validates untrusted contexts',async()=>{
 await seed();await seed(later);await ready();
 expect(await lookup([{championId:'122',role:'Mid'}])).toEqual([]);
 await expect(lookup([{championId:'122',role:'Top'}],later)).rejects.toThrow('Snapshot unavailable');
});
it('builds the lookup when the first catalogue is installed after publication',async()=>{
 await seed(sid,false);await ready();expect(await lookup([{championId:'122',role:'Top'}])).toEqual([]);
 await addCatalogue(sid);expect(await lookup([{championId:'122',role:'Top'}])).toEqual([pairs[0]]);
});
it('does not expose unpublished rows or let clients write or rebuild the shared index',async()=>{
 await seed();await ready();await seed(later);await db.query('select public.prepare_statistics_reference($1)',[later]);
 const published=await actor('authenticated',async()=> (await db.query('select distinct snapshot_id from public.statistics_reference_shards')).rows);
 expect(published).toEqual([{snapshot_id:sid}]);
 await expect(actor('anon',()=>lookup([]))).rejects.toThrow('permission');
 await expect(actor('authenticated',()=>db.query('select public.prepare_statistics_reference($1)',[sid]))).rejects.toThrow('permission');
 await expect(actor('authenticated',()=>db.query('delete from public.statistics_reference_shards'))).rejects.toThrow('permission');
});

it('rejects malformed or oversized request contexts without widening the published lookup',async()=>{
 await seed();await ready();
 for(const context of [null,{},[{championId:122,role:'Top'}],[{championId:'122',role:'Other'}],Array(11).fill({championId:'122',role:'Top'})]){
  await expect(actor('authenticated',()=>lookup(context))).rejects.toThrow('reference context');
 }
 await expect(actor('authenticated',()=>lookup([],'invalid'))).rejects.toThrow('Invalid snapshot');
});
