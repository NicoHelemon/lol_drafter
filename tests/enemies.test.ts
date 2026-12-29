import {expect, it} from 'vitest';
import {enemyDiagnostics, type Threat} from '../src/analysis/enemies';
import {AnalysisCorpus, prepareAnalysis, type AnalysisInput, type PreparedAnalysis} from '../src/analysis/model';
import {ExactAnalysis} from '../src/analysis/exact';
import {Simulation, type SimulationResult} from '../src/analysis/simulation';
import {ROLES} from '../src/domain/types';
import {champions} from '../src/data/provider';
import {analysisFixture} from './fixtures/analysis-state';

const tick = async () => {};
const pool = (...champions:string[]) => ({kind:'pool' as const,champions});
function prepare(enemy?:AnalysisInput['enemy'], bans:string[] = []) {
  const f=analysisFixture(), data=new AnalysisCorpus(champions.map(c=>c.id),f);
  for(const key of f.keys)data.apply(data.pack(key,f.raw(key)));
  const picks=ROLES.map((role,i)=>({role,championId:f.allies[i].split(':')[0]}));
  return prepareAnalysis(data,{picks,bans,enemy,seed:42});
}
function finish(p:PreparedAnalysis, samples?:number) {
  const engine=samples ? new Simulation(p,42,samples) : new ExactAnalysis(p,42);
  while(!engine.done)engine.step();
  return engine.finish();
}
function identities(rows:Threat[], result:SimulationResult) {
  for(const r of ROLES){
    const sum=(fn:(t:Threat)=>number)=>rows.filter(t=>t.role===r).reduce((s,t)=>s+fn(t),0);
    expect(sum(t=>t.appearance)).toBeCloseTo(1,12);
    expect(sum(t=>t.appearance*(t.mean??0))).toBeCloseTo(result.mean,12);
    expect(sum(t=>t.appearance*(t.impact??0))).toBeCloseTo(0,12);
    expect(sum(t=>t.presence!)).toBeCloseTo(1,12);
  }
}

it('uses legal weighted masses, retains flex roles and preserves every original metric and buffer',async()=>{
  const p=prepare(), result=finish(p), before=structuredClone(result);
  const {threats,worst}=await enemyDiagnostics(result,p,tick);
  expect(result).toEqual(before);
  identities(threats,result);
  // Darius has 75% of pre-conditioning Top weight. Three legal teams have masses .6, .2, .2.
  const flex=threats.filter(t=>t.championId==='122');
  expect(flex).toHaveLength(2);
  expect(flex[0]).toMatchObject({role:'Top',count:1,status:'ranked',appearance:.6,mean:-1,presence:1});
  expect(flex[0].impact).toBeCloseTo(-.8);
  expect(flex[0].lift).toBeCloseTo(1/.6);
  expect(flex[1]).toMatchObject({role:'Jungle',appearance:.2,mean:0,presence:0});
  expect(threats.filter(t=>t.status==='fixed' && t.impact===0)).toHaveLength(3);
  expect(worst.overall.map(i=>result.scores[i])).toEqual([-1,0,2]);
});

it('conditions uniform pools on bans and allies, and detects forced roles by matching',async()=>{
  const p=prepare({Top:pool('58','43','122','164'),Jungle:pool('56','122')},['43']);
  const result=finish(p), {threats}=await enemyDiagnostics(result,p,tick);
  identities(threats,result);
  expect(threats.filter(t=>['58','43'].includes(t.championId))).toHaveLength(0);
  expect(threats.find(t=>t.championId==='164')!.appearance).toBeCloseTo(2/3);
  const unique=prepare({Top:{kind:'fixed',championId:'122'},Jungle:pool('122','56')});
  for(const r of [finish(unique),finish(unique,300)]){
    const d=await enemyDiagnostics(r,unique,tick);
    expect(d.threats.filter(t=>t.status==='fixed')).toHaveLength(5);
    expect(d.threats.find(t=>t.status==='impossible')).toMatchObject({championId:'122',role:'Jungle',lift:null});
    expect(d.worst.high).toHaveLength(1);
    identities(d.threats,r);
  }
});

// Synthetic, already evaluated scenarios to isolate probability and presentation rules.
function sample(teams:number[][], scores:number[], weights?:number[]) {
  const prepared=prepare();
  const result:SimulationResult={...finish(prepared),method:weights?'exact':'monte-carlo',
    scores:Float64Array.from(scores),weights:weights?Float64Array.from(weights):undefined,
    championIds:Array.from({length:12},(_,i)=>String(i)),teams:Uint16Array.from(teams.flat()),
    N:teams.length,q10:-1,mean:scores.reduce((s,d,i)=>s+d*(weights?.[i]??1/teams.length),0)};
  prepared.pools=ROLES.map((_,r)=>Array.from(new Set(teams.map(t=>t[r])),champion=>({champion,key:champion,weight:1})));
  return {result,prepared};
}
it('shares the boundary across tied atoms proportionally, independent of traversal',async()=>{
  const teams=[0,1,2,3].map(i=>[i,4,5,6,7]);
  for(const order of [[0,1,2,3],[2,3,0,1]]){
    const {result,prepared}=sample(order.map(i=>teams[i]),order.map(i=>[-3,-1,-1,2][i]),order.map(i=>[.04,.03,.15,.78][i]));
    const {threats}=await enemyDiagnostics(result,prepared,tick);
    identities(threats,result);
    for(const [i,x] of [.4,.1,.5,0].entries())expect(threats.find(t=>t.championId===String(i))!.presence).toBeCloseTo(x,13);
  }
});
it('distinguishes rare, ranked and unseen options and retains repeated draws in statistics',async()=>{
  const teams=Array.from({length:399},(_,i)=>[i<199?0:1,4,5,6,7]);
  const {result,prepared}=sample(teams,teams.map(()=>-1));
  prepared.pools[0].push({champion:2,key:2,weight:1});
  const {threats,worst}=await enemyDiagnostics(result,prepared,tick);
  identities(threats,result);
  expect(threats.slice(0,3).map(t=>t.status)).toEqual(['rare','ranked','unseen']);
  expect(threats[2].mean).toBeNull();
  expect(threats[0].presence).toBeCloseTo(199/399);
  expect(worst.overall).toHaveLength(2);
  expect(worst.balanced).toHaveLength(1);
});
it('deduplicates assignments, preserves swaps and diversifies by champion identity',async()=>{
  const a=[0,1,2,3,4], b=[1,0,2,3,4], c=[0,1,2,5,6], d=[0,1,7,8,9];
  const {result,prepared}=sample([a,b,c,d,a],[-1,-1,0,2,-1]);
  const {worst}=await enemyDiagnostics(result,prepared,tick);
  expect(worst.overall.map(i=>result.teams.slice(i*5,i*5+5))).toEqual([a,b,c,d].map(t=>Uint16Array.from(t)));
  expect(worst.balanced.map(i=>result.scores[i])).toEqual([-1,0,2]);
  expect(worst.high.map(i=>result.scores[i])).toEqual([-1,2]);
});
it('reproduces empirical results without reweighting and honors cancellation',async()=>{
  const p=prepare(), r=finish(p,10000);
  const first=await enemyDiagnostics(r,p,tick);
  identities(first.threats,r);
  expect(first.threats.every(t=>t.appearance===t.count/r.N)).toBe(true);
  expect(await enemyDiagnostics(finish(p,10000),p,tick)).toEqual(first);
  await expect(enemyDiagnostics(r,p,async()=>{throw Error('cancelled');})).rejects.toThrow('cancelled');
});

it('combines flex roles before ranking a fixed team and reconditions after each ban',async()=>{
  const enemy={Top:pool('122','43','164'),Jungle:pool('56')};
  for(const [source,bans] of [[undefined,[]],[enemy,[]],[enemy,['122']]] as [AnalysisInput['enemy'],string[]][]){
    const p=prepare(source,bans),r=finish(p);
    const {suggestions}= (await enemyDiagnostics(r,p,tick)).bans;
    expect(suggestions[0].championId).toBe(bans.length?'43':'122');
    if(!source)expect(suggestions[0].enemy).toBeCloseTo(.8,12);
    for(const row of suggestions){
      expect(row.ally).toBe(0);
      expect(row.globalGain).toBe(row.enemyGain);
      expect(row.score).toBe(row.globalGain);
      expect(row.after).toBeCloseTo(finish(prepare(source,[...bans,row.championId])).mean,12);
    }
  }
});
