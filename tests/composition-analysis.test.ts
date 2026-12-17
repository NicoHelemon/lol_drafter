import {it,expect} from 'vitest';
import {ROLES,type Pair,type Role,type RoleCatalogue,type Pick} from '../src/domain/types';
import {demoDataset,initialState} from '../src/data/provider';
import {DEMO_MODEL} from '../src/domain/shrinkage';
import {indexPairs} from '../src/domain/scoring';
import {teamAdvantage} from '../src/domain/teamScore';
import {AnalysisCorpus,prepareAnalysis,hasLegalTeam,NoLegalTeamsError,SamplingLimitError,type AnalysisContext,type AnalysisInput} from '../src/analysis/model';
import {Simulation,describeScores,histogramIndex} from '../src/analysis/simulation';
const ally=['58','64','103','202','89'],enemy=['122','164','56','84','51','267'],ids=[...ally,...enemy];
const input=():AnalysisInput=>({picks:ROLES.map((role,i)=>({role,championId:ally[i]})),bans:[],seed:71232});
function fixture(withPairs=false){
 const entries:RoleCatalogue['entries']=[['122','Top',15000],['164','Top',5000],['122','Jungle',5000],['56','Jungle',5000],['84','Mid',5000],['51','ADC',5000],['267','Support',5000]].map(([championId,role,games])=>({championId:String(championId),role:role as Role,games:Number(games),lanePercent:.1,pickPercent:0}));
 const context:AnalysisContext={metadata:{...demoDataset(),snapshotId:'a'.repeat(64)},catalogue:{schemaVersion:1,source:'test',context:{tier:'synthetic',windowDays:14},capturedAt:'2026-12-16T00:00:00Z',fictional:true,entries},model:DEMO_MODEL};
 const corpus=new AnalysisCorpus(ids,context),pairs:Pair[]=[];
 if(withPairs)for(const a of ids)for(const ar of ROLES)for(const b of ids)for(const br of ROLES)for(const relation of ['with','vs'] as const){if(a===b||relation==='with'&&ar===br)continue;const n=Number(a)*3+Number(b)*7+ROLES.indexOf(ar)*11+ROLES.indexOf(br)*13;if(n%7===0)continue;pairs.push({candidateChampionId:a,candidateRole:ar,otherChampionId:b,otherRole:br,relation,games:100+n%5000,delta2:n%13===0?null:(n%41-20)/10});}
 for(const a of ids)for(const role of ROLES)corpus.apply(corpus.pack(`${a}:${role}`,pairs.filter(p=>p.candidateChampionId===a&&p.candidateRole===role)));
 return {context,corpus,pairs};
}
function run(sim:Simulation,chunk=5000){while(!sim.done)sim.step(chunk);return sim.finish();}
it('uses role games alone, including picks below 5% role share and pickrate, and rejects duplicate enemy champions',()=>{
 const f=fixture(),prepared=prepareAnalysis(f.corpus,input());expect(prepared.pools.map(p=>p.length)).toEqual([2,2,1,1,1]);const result=run(new Simulation(prepared,7));
 let xz=0,yx=0,yz=0;
 for(let n=0;n<result.N;n++){const picks=Array.from(result.teams.slice(n*5,n*5+5),i=>result.championIds[i]);if(new Set(picks).size!==5||picks.some(p=>ally.includes(p)))throw Error('Illegal sampled identity');if(picks[0]==='122'&&picks[1]==='56')xz++;else if(picks[0]==='164'&&picks[1]==='122')yx++;else if(picks[0]==='164'&&picks[1]==='56')yz++;else throw Error('Illegal team');}
 expect(xz/result.N).toBeCloseTo(.6,2);expect(yx/result.N).toBeCloseTo(.2,2);expect(yz/result.N).toBeCloseTo(.2,2);expect(result.rejects).toBeGreaterThan(0);expect(result.N).toBe(100000);expect(new Set(Array.from(result.scores)).size).toBe(1);
});
it('matches the hand-calculated weighted flex example for moments, quantiles and signs',()=>{
 const f=fixture(),p=prepareAnalysis(f.corpus,input());for(const m of p.synergies)m.values.fill(0);p.ally=0;for(const v of p.cross)v.fill(0);
 p.cross[0][0]=-22.5;p.cross[0][1]=45;p.cross[1][1]=-45;
 const r=run(new Simulation(p,7348));expect(r.mean).toBeCloseTo(-.2,2);expect(r.variance).toBeCloseTo(1.36,2);expect(r.q10).toBe(-1);expect(r.median).toBe(-1);expect(r.q90).toBe(2);expect(r.favorable).toBeCloseTo(.2,2);expect(r.neutral).toBeCloseTo(.2,2);expect(r.unfavorable).toBeCloseTo(.6,2);expect(r.contributions.sum).toBeCloseTo(r.mean,12);expect(r.histogram.reduce((s,b)=>s+b.mass,0)).toBeCloseTo(1,12);
});
it('is reproducible across chunk sizes, preserves repeated draws and retains the team-score association',()=>{
 const f=fixture(true),p=prepareAnalysis(f.corpus,input()),a=run(new Simulation(p,83,1000),7),b=run(new Simulation(p,83,1000),5000),other=run(new Simulation(p,84,1000));
 expect(a.teams).toEqual(b.teams);expect(a.scores).toEqual(b.scores);expect(a.rejects).toBe(b.rejects);expect(a.teams).not.toEqual(other.teams);
 const state=initialState('p','P');state.dataset.pairs=f.pairs;state.shrinkage=f.context.model;state.picks.ally=input().picks;const index=indexPairs(f.pairs);
 for(let n=0;n<a.N;n++){state.picks.enemy=ROLES.map((role,r)=>({role,championId:a.championIds[a.teams[n*5+r]]}));expect(a.scores[n]).toBeCloseTo(teamAdvantage(state,index).value!,12);}
 expect(a.contributions.sum).toBeCloseTo(a.mean,12);expect(a.coverage.overall.total).toBe(45);expect(a.coverage.allies.total).toBe(10);expect(a.coverage.matchups.total).toBe(25);expect(a.coverage.enemies.total).toBe(10);
});
it('removes allies and bans from EVERY enemy role before normalizing',()=>{
 const f=fixture();f.context.catalogue.entries.push({championId:'58',role:'Top',games:900000,lanePercent:99,pickPercent:50},{championId:'58',role:'Jungle',games:900000,lanePercent:99,pickPercent:50});
 const i=input();i.bans=['122'];const p=prepareAnalysis(f.corpus,i),r=run(new Simulation(p,9,100));expect(p.pools.map(p=>p.length)).toEqual([1,1,1,1,1]);for(const c of r.teams)expect(['58','122']).not.toContain(r.championIds[c]);
});
it('accepts arbitrary ally role assignments below the enemy threshold',()=>{const f=fixture();const i=input();i.picks[0].championId='64';i.picks[1].championId='58';expect(()=>prepareAnalysis(f.corpus,i)).not.toThrow();});
it('detects impossible assignments even when all role lists are nonempty',()=>{
 const f=fixture();f.context.catalogue.entries=f.context.catalogue.entries.filter(e=>e.championId!=='164'&&e.championId!=='56');expect(()=>prepareAnalysis(f.corpus,input())).toThrow(NoLegalTeamsError);
 expect(hasLegalTeam([[{champion:0,key:0,weight:1}],[{champion:0,key:0,weight:1}],[{champion:2,key:0,weight:1}],[{champion:3,key:0,weight:1}],[{champion:4,key:0,weight:1}]])).toBe(false);
});
it('distinguishes inefficient sampling from an impossible population and rejects partial results',()=>{const f=fixture(),s=new Simulation(prepareAnalysis(f.corpus,input()),2,100,1);expect(()=>s.finish()).toThrow('incomplete');expect(()=>s.step()).toThrow(SamplingLimitError);});
it('never turns data that was not loaded into an unknown interaction',()=>{
 const f=fixture(),fresh=new AnalysisCorpus(ids,f.context);expect(()=>prepareAnalysis(fresh,input())).toThrow('not finished loading');
});
it('keeps known zeros separate from absent directions and caches adjusted data without applying shrinkage twice',()=>{
 const f=fixture(),corpus=new AnalysisCorpus(ids,f.context),keys=['58:Top','122:Jungle'];const pair:Pair={candidateChampionId:'58',candidateRole:'Top',otherChampionId:'122',otherRole:'Jungle',relation:'vs',delta2:2,games:625};
 const row=corpus.pack(keys[0],[pair]);corpus.apply(row);corpus.apply(corpus.pack(keys[1],[]));const a=corpus.interaction(corpus.decode(keys[0]),corpus.decode(keys[1]),'vs');expect(a).toMatchObject({value:.5,directions:1});
 const cache=new AnalysisCorpus(ids,f.context);cache.apply(structuredClone(row));cache.apply(corpus.pack(keys[1],[]));expect(cache.interaction(cache.decode(keys[0]),cache.decode(keys[1]),'vs')).toEqual(a);
 corpus.apply(corpus.pack(keys[0],[{...pair,delta2:0}]));expect(corpus.interaction(corpus.decode(keys[0]),corpus.decode(keys[1]),'vs')).toMatchObject({value:0,directions:1});corpus.apply(corpus.pack(keys[0],[{...pair,games:undefined}]));expect(corpus.interaction(corpus.decode(keys[0]),corpus.decode(keys[1]),'vs')).toMatchObject({value:null,directions:0});corpus.apply(corpus.pack(keys[0],[]));expect(corpus.interaction(corpus.decode(keys[0]),corpus.decode(keys[1]),'vs')).toMatchObject({value:null,directions:0});
});
it('uses fixed [k/40,(k+1)/40) bins across zero and decimal boundaries without rounding scores',()=>{
 for(const x of [-1,-.9,-.7,-.3,-.1,-.075,-.05,-.025,0,.025,.05,.075,.1,.3,.7,.9,1])expect(histogramIndex(x)).toBe(Math.round(x*40));
 expect(histogramIndex(.3-Number.EPSILON)).toBe(11);expect(histogramIndex(-.3-Number.EPSILON)).toBe(-13);expect(histogramIndex(-Number.MIN_VALUE)).toBe(-1);expect(histogramIndex(Number.MIN_VALUE)).toBe(0);
 const r=describeScores(Float64Array.from([-1,-1,-1,0,2]));expect(r.q10).toBe(-1);expect(r.median).toBe(-1);expect(r.q90).toBe(2);expect(r.mean).toBeCloseTo(-.2,12);expect(r.variance).toBeCloseTo(1.36,12);expect(r.favorable+r.neutral+r.unfavorable).toBe(1);
});
it('rejects malformed selections and corrupt cached rows',()=>{
 const f=fixture(),i=input();i.picks[0]=i.picks[1];expect(()=>prepareAnalysis(f.corpus,i)).toThrow('five different');const row=f.corpus.pack('58:Top',[]);row.vs[0]=Infinity;expect(()=>f.corpus.apply(row)).toThrow('Corrupt');
});

it('agrees with weighted exhaustive enumeration of all legal flex teams including enemy synergies',()=>{
 const f=fixture(true),p=prepareAnalysis(f.corpus,input()),state=initialState('p','P'),index=indexPairs(f.pairs);state.dataset.pairs=f.pairs;state.shrinkage=f.context.model;state.picks.ally=input().picks;
 let mass=0,first=0,second=0;const chosen:number[]=[];
 function enumerate(role:number,weight:number){
  if(role===5){const champions=chosen.map((i,r)=>p.pools[r][i].champion);if(new Set(champions).size!==5)return;state.picks.enemy=ROLES.map((role,r)=>({role,championId:p.ids[champions[r]]}));const d=teamAdvantage(state,index).value!;mass+=weight;first+=weight*d;second+=weight*d*d;return;}
  p.pools[role].forEach((choice,i)=>{chosen[role]=i;enumerate(role+1,weight*choice.weight);});
 }
 enumerate(0,1);const mean=first/mass,variance=second/mass-mean*mean,r=run(new Simulation(p,1882));expect(Math.abs(r.mean-mean)).toBeLessThan(5*Math.sqrt(variance/r.N));expect(r.variance).toBeCloseTo(variance,3);expect(r.contributions.sum).toBeCloseTo(r.mean,12);
});
