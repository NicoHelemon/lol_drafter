import {createAnalysisFinalizer} from "../src/analysis/expectation";
import {describeSymmetric} from '../src/analysis/symmetric';
import {symmetricPools,banEffects,rankBans} from '../src/analysis/bans';
import type {SimulationResult} from '../src/analysis/simulation';
import {expect,it} from 'vitest';
import {ROLES} from '../src/domain/types';
import {AnalysisCorpus,NoLegalTeamsError,prepareAnalysis} from '../src/analysis/model';
import {analyzePool,preparePool} from '../src/analysis/pool';
import {ExactAnalysis} from '../src/analysis/exact';
import {Simulation} from '../src/analysis/simulation';
import {enemyDiagnostics,scenarioMasses} from '../src/analysis/enemies';
import {searchLoadingInput,validateSearchInput,type SearchInput} from '../src/analysis/search';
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
 for(const side of [diag.threats,diag.alliedPicks!])for(const role of ROLES){
  const rows=side.filter(t=>t.role===role);
  expect(rows.reduce((n,t)=>n+t.appearance,0)).toBeCloseTo(1,10);
  expect(rows.reduce((n,t)=>n+t.appearance*(t.mean??0),0)).toBeCloseTo(result.mean,10);
  expect(rows.reduce((n,t)=>n+t.appearance*(t.impact??0),0)).toBeCloseTo(0,10);
  expect(rows.reduce((n,t)=>n+t.presence!,0)).toBeCloseTo(1,10);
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
  for(const pick of x.alliedPicks!){
   const mirror=y.threats.find(t=>t.championId===pick.championId&&t.role===pick.role)!;
   expect(pick.appearance).toBeCloseTo(mirror.appearance,12);
   expect(pick.impact).toBeCloseTo(-mirror.impact!,12);
   expect(pick.presence).toBeCloseTo(mirror.presence!,12);
   expect(pick.lift).toBeCloseTo(mirror.lift!,12);
  }
  expect(x.mean).toBeCloseTo(-y.mean,12);
  for(const effect of effects(x)){
   const swapped=effects(y).find(t=>t.championId===effect.championId);
   if(effect.ally)expect(swapped!.globalGain).toBeCloseTo(-effect.globalGain,11);
  }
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
  const pick=all.alliedPicks!.find(t=>t.championId===id)!;
  expect(pick.mean).toBeCloseTo(r.mean,12);
  expect(pick.status).toBe('ranked');
  expect(r.alliedPicks!.find(t=>t.role==='Top')).toMatchObject({status:'fixed',impact:0});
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
 r.scores.fill(0);r.q10=r.q90=r.mean=0;
 const diag=await enemyDiagnostics(r,p,noop);
 for(const row of [...diag.threats,...diag.alliedPicks!])expect(row.presence).toBeCloseTo(row.appearance,12);
});

it('shares the remaining upper 6% across unequal tied masses at Q90',async()=>{
 const p=preparePool(c,input([['10','11','12','13'],...a.slice(1)],[['54'],...b.slice(1)]));
 const r=await analyzePool(p,42,noop);
 r.scores.set([3,1,1,-2]);r.weights!.set([.04,.03,.15,.78]);
 r.q10=-2;r.q90=1;r.mean=-1.26;
 const diag=await enemyDiagnostics(r,p,noop);
 const picks=diag.alliedPicks!.filter(x=>x.role==='Top');
 for(const [i,expected] of [.4,.1,.5,0].entries()){
  expect(picks[i].presence).toBeCloseTo(expected,13);
  expect(picks[i].lift).toBeCloseTo(expected/r.weights![i],12);
 }
});

it('distinguishes globally forced allied roles from unseen and rare legal alternatives',async()=>{
 const i=input([['10','11','12','13'],['10','11'],['3','4'],['4'],['5']],[['10'],...b.slice(1)]);
 const p=preparePool(c,i),r=await analyzePool(p,42,noop);
 // Jungle must take 11, Mid must take 3. Top can only use 12 or 13.
 for(const side of [(await enemyDiagnostics(r,p,noop)).alliedPicks!,(await run(i,true)).alliedPicks!]){
  expect(side.filter(t=>t.role==='Jungle').map(t=>t.status)).toEqual(['impossible','fixed']);
  expect(side.filter(t=>t.role==='Mid').map(t=>t.status)).toEqual(['fixed','impossible']);
 }
 const sample=await analyzePool(p,42,noop,true);
 for(let index=0;index<sample.N;index++)sample.allyTeams![index*5]=c.championIndex(index<199?'12':'13');
 p.joint[0].push({champion:c.championIndex('14'),key:c.keyIndex('14','Top'),weight:1});
 const top=(await enemyDiagnostics(sample,p,noop)).alliedPicks!.filter(t=>t.role==='Top');
 expect(top.map(t=>t.status)).toEqual(['impossible','impossible','rare','ranked','unseen']);
 expect(top[4].mean).toBeNull();
});

it('matches forced picks in independent Monte Carlo samples with overlapping pools',async()=>{
 const i=input([['122','86'],['1','2','86'],['3','4'],['4','5'],['5','6']],
  [['122','54'],['7','8'],['8','9'],['9','10'],['10','11']]);
 const p=preparePool(c,i),r=await analyzePool(p,101,noop,true);
 const {alliedPicks}=await enemyDiagnostics(r,p,noop);
 for(const [role,id] of [['Top','122'],['Top','86'],['Jungle','86']] as const){
  const pick=alliedPicks!.find(t=>t.role===role&&t.championId===id)!;
  const fixed=await analyzePool(preparePool(c,{...i,locks:{[role]:id}}),321,noop,true);
  let squares=0;
  for(let j=0;j<r.N;j++)if(r.allyTeams![j*5+ROLES.indexOf(role)]===c.championIndex(id))
   squares+=(r.scores[j]-pick.mean!)**2;
  const se=Math.sqrt(squares/(pick.count*(pick.count-1))+fixed.variance/fixed.N);
  expect(Math.abs(pick.mean!-fixed.mean)).toBeLessThan(5*se+1e-12);
 }
},15000);

function popular(size=3){
 const entries=ROLES.flatMap((role,r)=>Array.from({length:size},(_,i)=>({
  role,championId:ids[r*size+i],games:5000*(i+1),pickPercent:0,lanePercent:.1
 })));
 entries.push({role:'Top',championId:'54',games:4999,pickPercent:0,lanePercent:99});
 const data=new AnalysisCorpus(ids,{...context,catalogue:{...context.catalogue,entries}});
 data.loadCompact({with:Float64Array.from({length},(_,i)=>i%7-3),vs:Float64Array.from({length},(_,i)=>i%13-6),
  withMask:new Uint8Array(length).fill(3),vsMask:new Uint8Array(length).fill(1)});
 return data;
}
function anonymous(){
 const i=input(ROLES.map(()=>[]));i.enemy=undefined;return i;
}
it('conditions all ten popularity-weighted roles together with symmetric exact marginals and impacts',async()=>{
 const data=popular(),i=anonymous(),p=preparePool(data,i);
 expect(configurationSpace(i,data.context.catalogue,new Set(ids)).kind).toBe('partial');
 expect(()=>validateSearchInput(i,new Set(ids))).toThrow();
 expect(p.joint[0].map(x=>x.weight)).toEqual([5000,10000,15000]);
 const r=await analyzePool(p,42,noop),d=await enemyDiagnostics(r,p,noop);
 expect(r.method).toBe('exact');expect(r.N).toBe(6**5);
 expect(r.mean).toBeCloseTo(0,11);expect(r.favorable).toBeCloseTo(r.unfavorable,11);
 expect(d.bans).toEqual({symmetric:true,suggestions:[]});
 for(const x of effects(r))expect(x.globalGain).toBeCloseTo(0,11);
 for(const x of d.alliedPicks!){
  const y=d.threats.find(t=>t.championId===x.championId&&t.role===x.role)!;
  expect(x.appearance).toBeCloseTo(y.appearance,11);
  expect(x.impact).toBeCloseTo(-y.impact!,11);
 }
});
it('uses symmetric game weights in simulation and repeats the same accepted matchups',async()=>{
 const data=popular(5),p=preparePool(data,anonymous());
 const r=await analyzePool(p,42,noop),again=await analyzePool(p,42,noop);
 expect(r.method).toBe('monte-carlo');
 expect(r.N).toBe(100000);
 expect(Buffer.from(r.allyTeams!.buffer).equals(Buffer.from(again.allyTeams!.buffer))).toBe(true);
 expect(r.mean).toBe(0);
 expect(r.favorable).toBe(r.unfavorable);
 expect(r.q10).toBe(-r.q90);
 expect(r.contributions.sum).toBe(0);
 expect(r.coverage.allies).toEqual(r.coverage.enemies);
 expect(r.scores.length).toBe(r.N);
 expect(r.attempts-r.rejects).toBe(r.N);
 const d=await enemyDiagnostics(r,p,noop);
 expect(d.bans).toEqual({symmetric:true,suggestions:[]});
 for(const x of d.alliedPicks!){
  const y=d.threats.find(t=>t.championId===x.championId&&t.role===x.role)!;
  const w=1+c.championIndex(x.championId)%5;
  // Each role pair has total legal mass 15² - (1²+...+5²).
  const expected=w*(15-w)/170;
  for(const pick of [x,y])expect(Math.abs(pick.appearance-expected)).toBeLessThan(5*Math.sqrt(expected*(1-expected)/r.N));
  expect(x.appearance).toBe(y.appearance);
  expect(x.presence).toBe(y.presence);
  expect(x.impact!+y.impact!).toBe(0);
  expect(x.status).toBe(y.status);
  const role=ROLES.indexOf(x.role),id=data.championIndex(x.championId);
  let count=0,sum=0;
  for(let k=0;k<r.N;k++){
   if(r.allyTeams![5*k+role]===id){count++;sum+=r.scores[k];}
   if(r.teams[5*k+role]===id){count++;sum-=r.scores[k];}
  }
  expect(x.count).toBe(count/2);
  expect(x.appearance).toBe(count/(2*r.N));
  expect(x.impact).toBeCloseTo(sum/count,11);
 }
},15000);
it('matches conditional means and effective frequencies of a solo pool including a sub-threshold pick',async()=>{
 const data=popular(),i=anonymous();i.pools.Top=['1','54'];
 const p=preparePool(data,i),r=await analyzePool(p,42,noop),d=await enemyDiagnostics(r,p,noop);
 for(const id of i.pools.Top){
  const row=d.alliedPicks!.find(t=>t.championId===id)!;
  expect(row.appearance).toBeCloseTo(id==='1'?5/11:6/11,11);
  const fixed=await analyzePool(preparePool(data,{...i,locks:{Top:id}}),42,noop);
  expect(fixed.mean).toBeCloseTo(row.mean!,11);
 }
});
it('handles partial flexes, bans, imposed picks and a single remaining anonymous ally',async()=>{
 const data=popular(),i=anonymous();
 i.pools.Top=['1','54','122'];i.pools.Jungle=['122','4','5'];i.bans=['1','5'];
 i.locks.Mid='86';i.enemy={Support:{kind:'fixed',championId:'267'}};
 const r=await analyzePool(preparePool(data,i),42,noop);
 for(let k=0;k<r.N;k++){
  const picks=[...r.allyTeams!.subarray(k*5,k*5+5),...r.teams.subarray(k*5,k*5+5)].map(j=>data.ids[j]);
  if(new Set(picks).size!==10||picks.some(id=>i.bans.includes(id))||picks[2]!=='86'||picks[9]!=='267'||
    !i.pools.Top.includes(picks[0])||!i.pools.Jungle.includes(picks[1]))throw Error('illegal partial draft');
 }
 i.locks={...i.locks,Top:'54',Jungle:'122',ADC:'51'};
 expect(configurationSpace(i,data.context.catalogue,new Set(ids)).kind).toBe('partial');
 expect(preparePool(data,i).joint.slice(0,5).map(xs=>xs.length)).toEqual([1,1,1,1,3]);
});

it('loads general ally rows even opposite a custom role, without reviving exhausted pools',()=>{
 const data=popular(),i=anonymous();
 i.enemy={Top:{kind:'fixed',championId:'122'}};
 const keys=data.keys(searchLoadingInput(i,data.context.catalogue));
 expect(keys).toEqual(expect.arrayContaining(['1:Top','2:Top','3:Top','122:Top']));
 expect(keys).not.toContain('54:Top');
 i.pools.Top=['122','54'];i.bans=['54'];
 expect(configurationSpace(i,data.context.catalogue,new Set(ids)).kind).toBe('incompatible');
 expect(()=>preparePool(data,i)).toThrow(/available candidate/);
});

it('keeps the pool path even when all anonymous roles have only one legal choice',async()=>{
 const data=popular(2),i=anonymous();
 // One selected Top and nine anonymous slots, then one anonymous ally.
 i.locks.Top='1';
 const first=await analyzePool(preparePool(data,i),42,noop);
 expect(first.N).toBe(16);
 i.locks={Top:'1',Jungle:'3',Mid:'5',ADC:'7'};
 i.enemy={Support:{kind:'fixed',championId:'9'}};
 expect(configurationSpace(i,data.context.catalogue,new Set(ids)).kind).toBe('partial');
 const last=await analyzePool(preparePool(data,i),42,noop);
 expect(last.method).toBe('exact');expect(last.N).toBe(1);
});

function effects(r:SimulationResult){
 const {total,rows}=scenarioMasses(r,r.teams);
 return banEffects(r,total.mass,rows,r.allyTeams?scenarioMasses(r,r.allyTeams).rows:undefined);
}

it.each([true,false])('re-enumerates both exclusions for every possible ban, weighted=%s',async weighted=>{
 const right=[['122','164'],['122','56'],['84'],['51'],['267']];
 const i=input([['122','86'],['2','56'],['3'],['4'],['5']],right);
 if(weighted)i.enemy=undefined;
 const evaluate=(j:SearchInput)=>analyzePool(preparePool(c,j),42,noop);
 const r=await evaluate(i),rows=effects(r);
 expect(r.method).toBe('exact');
 expect(rows.map(x=>x.championId).sort()).toEqual(['122','164','56']);
 for(const x of rows){
  const id=x.championId;
  const both=await evaluate({...i,bans:[id]});
  // Remove the champion only from enemy choices, preserving original game weights.
  const entries=context.catalogue.entries;
  let enemy;
  try{
   context.catalogue.entries=entries.filter(e=>e.championId!==id);
   enemy=await evaluate(weighted?i:{...i,enemy:input(a,right.map(p=>p.filter(v=>v!==id))).enemy});
  }finally{context.catalogue.entries=entries;}
  expect(x.after).toBeCloseTo(both.mean,12);
  expect(x.globalGain).toBeCloseTo(both.mean-r.mean,12);
  expect(x.enemyGain).toBeCloseTo(enemy.mean-r.mean,12);
  expect(x.score).toBe(Math.min(x.enemyGain,x.globalGain));
  if(!x.ally)expect(x.globalGain).toBe(x.enemyGain);
  expect(effects(both).some(t=>t.championId===id)).toBe(false);
 }
});

it('excludes picks forced across teams, locks and pre-existing bans',async()=>{
 const i=input(a,[['122','86'],['6','10','11'],['7'],['8'],['9']]);
 i.bans=['11'];i.locks.Mid='3';i.enemy!.ADC={kind:'fixed',championId:'8'};
 const rows=effects(await run(i));
 expect(rows.map(x=>x.championId).sort()).toEqual(['10','6']);
});

it('caps weak allied removals, charges good allies and rejects gains with either sign wrong',async()=>{
 // Three equally likely atoms: shared pick on A, on B, or absent.
 const r=await run(input());
 for(const [ally,enemy] of [[.03,-.06],[-.03,-.03],[-.06,0],[.09,-.06],[-.09,.03],[.06,-.06]]){
  const rows=banEffects({...r,mean:0},3,ids.map(id=>({count:+(id==='122'),mass:1,scoreSum:enemy,squares:0})),
   ids.map(()=>({count:1,mass:1,scoreSum:ally,squares:0})));
  expect(rows[0].enemyGain).toBeCloseTo(-enemy/2,12);
  expect(rows[0].globalGain).toBeCloseTo(-ally-enemy,12);
  const score=Math.min(-enemy/2,-ally-enemy);
  expect(rows[0].score).toBeCloseTo(score,12);
  expect(rankBans(rows,false)).toHaveLength(score>0?1:0);
 }
});

it('retains a tiny exact survivor and rejects unsupported Monte Carlo gains',async()=>{
 const r=await run(input());
 const scores=Float64Array.of(-1,-1,2),weights=Float64Array.of(.5,.5,1e-18);
 const teams=r.teams.slice();
 teams[0]=teams[5]=c.championIndex('122');teams[10]=c.championIndex('54');
 const tiny=effects({...r,teams,allyTeams:undefined,scores,weights,mean:-1});
 const x=tiny.find(t=>t.championId==='122')!;
 expect(x.after).toBe(2);
 expect(rankBans([x],false)).toHaveLength(1);
 const valid={...x,enemyCount:100,remaining:100};
 expect(rankBans([valid],true)).toHaveLength(1);
 for(const patch of [{enemyCount:99},{remaining:99},{enemySE:2},{globalSE:2}])
  expect(rankBans([{...valid,...patch}],true)).toHaveLength(0);
});

it('matches direct paired standard errors on the same accepted draws',async()=>{
 const r=await run(input(),true);
 const x=effects(r).find(t=>t.championId==='122')!;
 for(const both of [true,false]){
  let ss=0;
  const id=c.championIndex('122'),q=1-x.enemy-(both?x.ally:0);
  for(let i=0;i<r.N;i++){
   const keep=r.teams[5*i]!==id&&(!both||r.allyTeams![5*i]!==id);
   const centered=r.scores[i]-r.mean;
   ss+=((keep?(centered-(both?x.globalGain:x.enemyGain))/q:0)-centered)**2;
  }
  expect(both?x.globalSE:x.enemySE).toBeCloseTo(Math.sqrt(ss/(r.N*(r.N-1))),10);
 }
});

it('splits neutral mass, reflects exact bin boundaries and cuts discrete tails consistently',()=>{
 const r=describeSymmetric(Float64Array.of(0,.025,-.05,.075,-.1));
 expect([r.q10,r.median,r.q90]).toEqual([-.1,0,.1]);
 expect(r.worst10Average).toBe(-.1);
 expect(r.histogram.map(b=>b.index)).toEqual([-5,-4,-3,-2,-1,0,1,2,3,4]);
 expect(r.histogram.every(b=>b.mass===.1)).toBe(true);
 expect(r.histogram.reduce((s,b)=>s+b.count,0)).toBe(5);
 expect(r.histogram.reduce((s,b)=>s+b.zeroMass!,0)).toBe(r.neutral);
 const tied=describeSymmetric(Float64Array.of(-3,2,-2,0),Float64Array.of(.1,.3,.2,.4));
 expect(tied.worst10Average).toBeCloseTo(-2.5,12);
 expect([tied.q10,tied.q90]).toEqual([-2,2]);
 const zero=describeSymmetric(Float64Array.of(0,0));
 expect([zero.q10,zero.q90,zero.neutral,zero.worst10Average]).toEqual([0,0,1,0]);
});

it('requires structural symmetry even when the observed mean is zero',async()=>{
 const data=popular(5),p=preparePool(data,anonymous());
 expect(symmetricPools(p.joint)).toBe(true);
 p.joint[0][0].weight++;
 expect(symmetricPools(p.joint)).toBe(false);
 const i=anonymous();i.pools.Top=['1','2','3','4','5'];
 const mixed=preparePool(data,i),r=await analyzePool(mixed,42,noop);
 expect(r.symmetric).toBeUndefined();
 const d=await enemyDiagnostics({...r,mean:0},mixed,noop);
 expect(d.bans.symmetric).toBe(false);
});

it('weights mirrored support once and shares tied tail mass even at zero',async()=>{
 const data=popular(5),p=preparePool(data,anonymous());
 const r=await analyzePool(p,42,noop);
 r.scores.fill(0);r.q10=r.q90=0;
 for(let j=0;j<r.N;j++){
  r.allyTeams![5*j]=data.championIndex(j<399?'1':'2');
  r.teams[5*j]=data.championIndex(j<400?'3':'4');
 }
 const d=await enemyDiagnostics(r,p,noop);
 for(const side of [d.alliedPicks!,d.threats]){
  expect(side.find(t=>t.championId==='1')).toMatchObject({count:199.5,status:'rare'});
  expect(side.find(t=>t.championId==='3')).toMatchObject({count:200,status:'ranked'});
  for(const t of side)expect(t.presence).toBeCloseTo(t.appearance,12);
 }
});

it('matches joint enumeration on competing pools, excludes forced bans and preserves exact mirrors',async()=>{
 const finish=createAnalysisFinalizer();
 const mirror=ROLES.map((_,r)=>[String(r*2+1),String(r*2+2)]);
 for(const config of [input(),input(a,[['122','86'],...b.slice(1)]),input(mirror,mirror)]){
  const p=preparePool(c,config),exact=await run(config);
  const sample=await analyzePool(p,42,noop,true);
  const {result,enemies}=await finish(c,p,[],sample,noop);
  expect(result.meanMethod).toBe('exact');
  expect(result.mean).toBeCloseTo(exact.mean,12);
  expect(enemies.bans.suggestions.map(x=>x.championId)).toEqual(exact.bans.suggestions.map(x=>x.championId));
  for(const side of ['alliedPicks','threats'] as const)for(const [i,t] of enemies[side]!.entries()){
   const row=exact[side]![i];
   expect(t.appearance).toBeCloseTo(row.appearance,12);
   expect(t.impact).toBeCloseTo(row.impact!,12);
  }
  if(sample.symmetric){
   expect(result.mean).toBe(0);
   expect(enemies.bans.suggestions).toEqual([]);
   for(const [i,t] of enemies.threats.entries()){
    expect(enemies.alliedPicks![i]).toMatchObject({lift:t.lift,presence:t.presence,impact:-t.impact!||0});
   }
  }
 }
});
