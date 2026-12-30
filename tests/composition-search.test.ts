import * as moments from '../src/projection/moments';
import {it,expect,vi} from 'vitest';
import {AnalysisCorpus,prepareAnalysis,type AnalysisInput} from '../src/analysis/model';
import {ExactAnalysis,describeWeightedScores} from '../src/analysis/exact';
import {ROLES,type Role} from '../src/domain/types';
import {analysisFixture} from './fixtures/analysis-state';
import {findBestCompositions,diverseRecommendations,championDistance,summarizeSearchScores,searchInput,searchKey,validateSearchInput,searchLoadingInput,type SearchInput,type CompositionRecommendation} from '../src/analysis/search';
import {emptyAnalysisTeam,editAnalysisPool,importAnalysisPlayer} from '../src/analysis/teams';
const fast={yield:async()=>{}};
function fixture(){const f=analysisFixture(),ids=[...new Set(f.keys.map(k=>k.split(':')[0]))],c=new AnalysisCorpus(ids,f);for(const id of ids)for(const r of ROLES)c.apply(c.pack(`${id}:${r}`,f.raw(`${id}:${r}`)));return c;}
function input():SearchInput {return {pools:{Top:['58','43'],Jungle:['64'],Mid:['103'],ADC:['202'],Support:['89']},locks:{},enemy:undefined,bans:[],seed:20261217};}
it('enumerates every legal allied composition exactly once and matches the 2A weighted distribution, including coverage and enemy synergies',async()=>{
 const c=fixture(),i=input(),out=await findBestCompositions(c,i,fast);expect(out.exact).toBe(true);expect(out.explored).toBe(2);expect(out.recommendations).toHaveLength(2);expect(new Set(out.recommendations.map(r=>r.id)).size).toBe(2);
 for(const row of out.recommendations){const p=prepareAnalysis(c,{picks:row.picks,enemy:i.enemy,bans:i.bans,seed:i.seed}),engine=new ExactAnalysis(p,i.seed);while(!engine.done)engine.step();const r=engine.finish();
  for(const key of ['mean','standardDeviation','q10','median','q90','worst10Average','favorable'] as const)expect(row[key]).toBeCloseTo(r[key],12);
  for(const k of ['allies','enemies','matchups','overall'] as const)for(const v of ['missing','one','two','knownFraction','total'] as const)expect(row.coverage[k][v]).toBeCloseTo(r.coverage[k][v],12);
  expect(row.contributions.sum).toBeCloseTo(row.mean,12);expect(row.N).toBe(r.N);expect(row.standardError).toBe(0);
 }
});
it('honors exotic locks outside the pool, bans, fixed opponents, mixed weighted pools, and global uniqueness',async()=>{
 const c=fixture(),i=input();i.locks.Top='43';i.pools.Top=[];i.pools.Jungle=['64','58'];i.bans=['64'];i.enemy={Mid:{kind:'fixed',championId:'84'},Support:{kind:'pool',champions:['267','43']}};
 const r=await findBestCompositions(c,i,fast);expect(r.explored).toBe(1);expect(r.recommendations[0].picks.map(p=>p.championId)).toEqual(['43','58','103','202','89']);expect(r.recommendations[0].method).toBe('exact');
 const individual:AnalysisInput={picks:r.recommendations[0].picks,bans:i.bans,enemy:i.enemy,seed:i.seed};const direct=new ExactAnalysis(prepareAnalysis(c,individual),i.seed);while(!direct.done)direct.step();expect(r.recommendations[0].mean).toBeCloseTo(direct.finish().mean,12);
 expect(searchLoadingInput(i).picks).toContainEqual({role:'Top',championId:'43'});
});
it('uses a combinatorial feasibility check and preserves feasible rare conditional opponents',async()=>{
 const c=fixture(),i=input();i.pools.Top=['58','122'];i.pools.Jungle=['64','122'];i.enemy={Top:{kind:'pool',champions:['58','64','103','202','89','164']},Jungle:{kind:'fixed',championId:'56'},Mid:{kind:'fixed',championId:'84'},ADC:{kind:'fixed',championId:'51'},Support:{kind:'fixed',championId:'267'}};
 const r=await findBestCompositions(c,i,fast);expect(r.explored).toBe(3);expect(r.feasible).toBe(3);expect(r.recommendations.every(r=>new Set(r.picks.map(p=>p.championId)).size===5)).toBe(true);
 i.locks={Top:'58'};i.enemy.Top={kind:'pool',champions:['103','202','89']};await expect(findBestCompositions(c,i,fast)).rejects.toThrow('No legal pair');
});
it('refuses invalid locks and large spaces explicitly instead of silently truncating or falling back to a general population',()=>{
 const c=fixture(),i=input();i.locks.Top='58';i.bans=['58'];expect(()=>validateSearchInput(i,new Set(c.ids))).toThrow('banned');i.bans=[];i.enemy={Top:{kind:'fixed',championId:'58'}};expect(()=>validateSearchInput(i,new Set(c.ids))).toThrow('conflict');i.enemy={Top:{kind:'pool',champions:[]}};expect(()=>validateSearchInput(i,new Set(c.ids))).toThrow('Every custom');
 const ids=Array.from({length:100},(_,i)=>String(i+1)),huge={...input(),pools:Object.fromEntries(ROLES.map(r=>[r,ids])) as SearchInput['pools']};expect(()=>validateSearchInput(huge,new Set(ids))).toThrow('no candidates were truncated');
});
it('computes weighted left quantiles and partial-tail averages without constructing a histogram',()=>{
 for(const [values,weights] of [[[-1,0,2],[3,1,1]],[[1,3,-7],[.04,.9,.06]],[[2,-1,0],[1,1,1]]] as [number[],number[]][]){const scores=Float64Array.from(values),w=Float64Array.from(weights),expected=describeWeightedScores(scores,w),actual=summarizeSearchScores(scores,w);for(const k of ['mean','standardDeviation','q10','median','q90','worst10Average','favorable'] as const)expect(actual[k]).toBeCloseTo(expected[k],12);expect(actual).not.toHaveProperty('histogram');}
});
it('applies greedy mean-first diversity by champion identity, with a pure ranking option and fewer than five results when needed',()=>{
 const row=(ids:string[],mean:number)=>({id:ids.join(':'),picks:ids.map((championId,i)=>({championId,role:ROLES[i]})),mean}) as CompositionRecommendation;
 const rows=[row(['1','2','3','4','5'],10),row(['1','2','3','4','6'],9),row(['1','2','3','7','8'],8),row(['3','2','1','4','5'],7),row(['1','2','9','10','11'],6)];
 expect(championDistance(rows[0].picks,rows[3].picks)).toBe(0);expect(diverseRecommendations(rows,'overall',5)).toEqual(rows);
 const balanced=diverseRecommendations(rows,'balanced');expect(balanced).toEqual([rows[0],rows[2],rows[4]]);const high=diverseRecommendations(rows,'high');expect(high).toEqual([rows[0],rows[4]]);
 for(const a of balanced)for(const b of balanced)if(a!==b)expect(championDistance(a.picks,b.picks)).toBeGreaterThanOrEqual(2);
});
it('keeps all player pools but invalidates only effective search constraints, not an unlocked selection or unused secondary pool',()=>{
 let team=importAnalysisPlayer(emptyAnalysisTeam(),'Top',{id:'p',name:'Nicolas',main_role:'Top',rank:null,version:1,role_pools:{Top:['58','43'],Jungle:[],Mid:['103'],ADC:[],Support:[]}});for(const r of ROLES.slice(1))team=editAnalysisPool(team,r,input().pools[r]);
 const before=searchInput(team,[],undefined,7),key=searchKey('s',before);team.seats.Top.player!.pools.Mid.push('43');expect(searchKey('s',searchInput(team,[],undefined,7))).toBe(key);expect(team.seats.Top.player!.identity.name).toBe('Nicolas');expect(team.seats.Top.player!.importedPools.Mid).toEqual(['103']);
 team.seats.Top.fixed='58';const locked=searchKey('s',searchInput(team,[],undefined,7));team=editAnalysisPool(team,'Top',['43']);expect(searchKey('s',searchInput(team,[],undefined,7))).toBe(locked);team.seats.Top.fixed='43';expect(searchKey('s',searchInput(team,[],undefined,7))).not.toBe(locked);
});
it('is deterministic and checks cancellation in generation and evaluation',async()=>{
 const c=fixture(),i=input(),a=await findBestCompositions(c,i,fast),b=await findBestCompositions(c,i,fast);expect(a.recommendations).toEqual(b.recommendations);
 let phase='';await expect(findBestCompositions(c,i,{...fast,progress:p=>{phase=p;},check:()=>{if(phase==='exploring')throw new DOMException('Cancelled','AbortError');}})).rejects.toThrow('Cancelled');
});
it('recovers tiny feasible masses, conditions rare draws and falls back only after a numerical failure',async()=>{
 const f=analysisFixture(),ids=Array.from({length:70},(_,i)=>String(i+1)),context={...f,catalogue:{...f.catalogue,entries:ROLES.flatMap((role,r)=>[{role,championId:String(r+1),games:1e15,lanePercent:100,pickPercent:1},...Array.from({length:10},(_,j)=>({role,championId:String(11+r*10+j),games:5000+j*100,lanePercent:100,pickPercent:1}))])}};
 const c=new AnalysisCorpus(ids,context);for(const id of ids)for(const r of ROLES)c.apply(c.pack(`${id}:${r}`,[]));const i:SearchInput={pools:Object.fromEntries(ROLES.map((r,i)=>[r,[String(i+1)]])) as Record<Role,string[]>,locks:{},bans:[],seed:4294967295,enemy:undefined};
 const stable=await findBestCompositions(c,i,fast);
 expect(stable.exact).toBe(true);
 expect(stable.conditionalFallbacks).toBe(1);
 expect(stable.recommendations[0]).toMatchObject({N:100000,method:'monte-carlo',mean:0});
 const check=vi.spyOn(moments,'checkedMoments').mockImplementationOnce(()=>{throw new moments.UnstableMoments('test');});
 const out=await findBestCompositions(c,i,fast).finally(()=>check.mockRestore());
 expect(out.exact).toBe(false);expect(out.conditionalFallbacks).toBe(3);expect(out.feasible).toBe(1);expect(out.stages.map(s=>s.phase)).toEqual(['generation','exploring','refining','finalizing']);expect(out.recommendations[0]).toMatchObject({mean:0,N:100000,method:'monte-carlo',coverage:{overall:{missing:45}}});expect(out.warnings.join(' ')).toContain('Global optimality');
});
