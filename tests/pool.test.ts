import {expect,it} from 'vitest';
import {ROLES} from '../src/domain/types';
import {AnalysisCorpus,NoLegalTeamsError,prepareAnalysis} from '../src/analysis/model';
import {analyzePool,preparePool} from '../src/analysis/pool';
import {ExactAnalysis} from '../src/analysis/exact';
import {Simulation} from '../src/analysis/simulation';
import {enemyDiagnostics,scenarioMasses} from '../src/analysis/enemies';
import {validateSearchInput,type SearchInput} from '../src/analysis/search';
import {configurationSpace} from '../src/analysis/configuration';
import {analysisFixture} from './fixtures/analysis-state';

const noop=async()=>{};
const ids=Array.from({length:25},(_,i)=>String(i+1)).concat(['122','86','54','164','56','84','51','267']);
const context=analysisFixture();
const c=new AnalysisCorpus(ids,context);
const length=c.width*(c.width-1)/2;
c.loadCompact({with:Float64Array.from({length},(_,i)=>i%7-3),vs:Float64Array.from({length},(_,i)=>i%13-6),
 withMask:new Uint8Array(length).fill(3),vsMask:new Uint8Array(length).fill(1)});
const a=[['122','86'],['2'],['3'],['4'],['5']], b=[['122','54'],['6'],['7'],['8'],['9']];
function input(left=a,right=b):SearchInput{
 return {pools:Object.fromEntries(ROLES.map((r,i)=>[r,left[i]])) as SearchInput['pools'],
  enemy:Object.fromEntries(ROLES.map((r,i)=>[r,{kind:'pool',champions:right[i]}])),locks:{},seed:42,bans:[]};
}
async function run(i:SearchInput,simulate=false){
 const p=preparePool(c,i),result=await analyzePool(p,i.seed,noop,simulate);
 const diag=await enemyDiagnostics(result,p,noop);
 for(const role of ROLES){
  const rows=diag.threats.filter(t=>t.role===role);
  expect(rows.reduce((n,t)=>n+t.appearance,0)).toBeCloseTo(1,10);
  expect(rows.reduce((n,t)=>n+t.appearance*(t.mean??0),0)).toBeCloseTo(result.mean,10);
  expect(rows.reduce((n,t)=>n+t.appearance*(t.impact??0),0)).toBeCloseTo(0,10);
  expect(rows.reduce((n,t)=>n+t.presence,0)).toBeCloseTo(1,10);
 }
 return {...result,...diag};
}
it('Darius/Garen vs Darius/Malphite gives three equal atoms, even with duplicate simulated rows',async()=>{
 for(const sim of [false,true]){
  const r=await run(input(),sim),m=new Map<string,number>();
  for(let j=0;j<r.N;j++){
   const pair=c.ids[r.allyTeams![j*5]]+'-'+c.ids[r.teams[j*5]];
   m.set(pair,(m.get(pair)??0)+(r.weights?.[j]??1/r.N));
  }
  expect([...m.keys()].sort()).toEqual(['122-54','86-122','86-54']);
  for(const v of m.values())expect(Math.abs(v-1/3)).toBeLessThan(sim ? .008 : 1e-14);
  for(const side of [r.allyTeams!,r.teams]){
   const {rows,total}=scenarioMasses(r,side,false);
   expect(Math.abs(rows[c.championIndex('122')].mass/total.mass-1/3)).toBeLessThan(sim ? .008 : 1e-14);
   expect(rows.reduce((s,x)=>s+x.scoreSum,0)/total.mass).toBeCloseTo(5*r.mean,9);
  }
  expect(r.worst.overall).toHaveLength(3);
  expect(r.worst.high).toHaveLength(1);
  expect(r.threats.find(t=>t.championId==='122')!.appearance).toBeCloseTo(1/3,sim?1:12);
 }
});
it('mirrors the complete distribution with flex picks and swapped sides',async()=>{
 const left=[['1','2','3'],['1','3','4'],['5','6'],['7','8'],['9','10','11']];
 for(const right of [left,[...left.slice(0,4),['9','12']]]){
  const x=await run(input(left,right)),y=await run(input(right,left));
  expect(x.mean).toBeCloseTo(-y.mean,12);
  expect(x.standardDeviation).toBeCloseTo(y.standardDeviation,12);
  expect(x.favorable).toBe(y.unfavorable);
  expect(x.unfavorable).toBe(y.favorable);
  expect([...x.scores.slice().sort()]).toEqual([...y.scores.map(v=>-v||0).sort()]);
 }
});
it('uses raw compatible enemy mass, including general roles, for each allied marginal and matches 2A',async()=>{
 const i=input(a,[['122','54'],['6'],['7'],['8'],['9']]);
 i.enemy!.Top={kind:'general'};
 const all=await run(i);
 expect(all.N).toBe(3);
 // Darius only allows Camille (5k), Garen allows Darius (15k) or Camille (5k).
 expect([...all.weights!].sort()).toEqual([.2,.2,.6]);
 let mean=0;
 for(const id of a[0]){
  const fixed={...i,locks:{Top:id}},r=await run(fixed);
  const p=prepareAnalysis(c,{picks:ROLES.map((role,k)=>({role,championId:k?a[k][0]:id})),enemy:i.enemy,bans:[],seed:42});
  const engine=new ExactAnalysis(p,42);while(!engine.done)engine.step();
  const individual=engine.finish();
  for(const k of ['mean','standardDeviation','worst10Average','favorable','q10','q90'] as const)expect(r[k]).toBeCloseTo(individual[k],12);
  expect(r.coverage.overall.total).toBeCloseTo(45);
  expect(r.contributions.sum).toBeCloseTo(r.mean,12);
  mean+=individual.mean*(id==='122' ? .2 : .8);
 }
 expect(all.mean).toBeCloseTo(mean,12);
});
it('agrees with individual sampling on a large disjoint space and repeats by seed',async()=>{
 const i=input(a,ROLES.map(()=>ids.slice(7,22)));i.locks.Top='86';
 const r=await run(i),again=await analyzePool(preparePool(c,i),42,noop);
 for(const key of ['scores','teams','allyTeams'] as const)
  expect(Buffer.from(r[key]!.buffer).equals(Buffer.from(again[key]!.buffer))).toBe(true);
 const sim=new Simulation(prepareAnalysis(c,{picks:ROLES.map((role,k)=>({role,championId:k?a[k][0]:'86'})),bans:[],seed:42,enemy:i.enemy}),42);
 while(!sim.done)sim.step();
 const other=sim.finish();
 expect(Math.abs(r.mean-other.mean)).toBeLessThan(5*Math.sqrt((r.variance+other.variance)/r.N));
 expect(Math.abs(r.favorable-other.favorable)).toBeLessThan(.012);
});
it('resolves extreme overlap with weighted matching and preserves conditional frequencies',async()=>{
 const shared=Array.from({length:5},()=>['1','2','3','4','5','6','7','8','9']);
 const i=input(shared,shared);i.enemy!.Top={kind:'general'};
 const r=await run(i);
 expect(r.directDraws!).toBeGreaterThan(99000);
 expect(Math.abs(r.threats.find(t=>t.championId==='122')!.appearance-.75)).toBeLessThan(.008);
 for(let j=0;j<r.N;j++)if(new Set([...r.teams.subarray(j*5,j*5+5),...r.allyTeams!.subarray(j*5,j*5+5)]).size!==10)throw Error('duplicate');
});
it('distinguishes forced, impossible, banned, exhausted and cancelled configurations',async()=>{
 const i=input();i.locks.Top='122';
 const r=await run(i,true);
 expect(r.threats.filter(t=>t.role==='Top').map(t=>t.status).sort()).toEqual(['fixed','impossible']);
 i.bans=['54'];expect(()=>preparePool(c,i)).toThrow(NoLegalTeamsError);
 i.bans=['122','54'];i.locks={};expect(()=>preparePool(c,i)).toThrow(NoLegalTeamsError);
 const huge=input(ROLES.map(()=>ids),b);
 expect(()=>validateSearchInput(huge,new Set(ids))).toThrow(/too large/);
 expect(configurationSpace(huge,c.context.catalogue,new Set(ids)).kind).toBe('multiple');
 const p=preparePool(c,huge);
 await expect(analyzePool(p,42,async n=>{if(n)throw Error('cancelled');})).rejects.toThrow('cancelled');
});
it('splits tied boundary mass proportionally across possible picks',async()=>{
 const p=preparePool(c,input()),r=await analyzePool(p,42,noop);
 r.scores.fill(0);r.q10=r.mean=0;
 for(const row of (await enemyDiagnostics(r,p,noop)).threats)expect(row.presence).toBeCloseTo(row.appearance,12);
});
