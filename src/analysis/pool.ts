import {symmetricPools} from './bans';
import {describeSymmetric} from './symmetric';
import {ROLES} from '../domain/types';
import {AnalysisCorpus, ANALYSIS_SAMPLES, hasLegalTeam, NoLegalTeamsError, prepareRolePopulation, prepareEnemyPopulation, SamplingLimitError, type PoolChoice} from './model';
import {anonymousAlly, searchPools, validatePoolInput, type SearchInput} from './search';
import {coverage, describeWeightedScores} from './exact';
import {describeScores, type SimulationResult} from './simulation';

export const POOL_EXACT_LIMIT = 100_000;

export function preparePool(data: AnalysisCorpus, input: SearchInput) {
  validatePoolInput(input, new Set(data.ids));
  const sources = Object.fromEntries(searchPools(input).map((champions,r)=>{
    const role=ROLES[r];
    if (anonymousAlly(input,role)) return [role,{kind:'general'}];
    return [role, champions.length===1 ? {kind:'fixed',championId:champions[0]} : {kind:'pool',champions}];
  }));
  const allies = prepareRolePopulation(data,new Set(input.bans),sources,'ally');
  const enemy = prepareEnemyPopulation(data, new Set(input.bans), input.enemy);
  const joint = [...allies.pools, ...enemy.pools];
  if (!hasLegalTeam(joint)) throw new NoLegalTeamsError('No legal matchup exists across the ten roles.');
  const bound = joint.reduce((n,p) => n*p.length, 1);
  const pairs = [];
  for (let r=0; r<10; r++) for (let s=r+1; s<10; s++) {
    const group = s<5 ? 0 : r<5 ? 1 : 2;
    const width = joint[s].length;
    const values = new Float64Array(joint[r].length*width), directions = new Uint8Array(values.length);
    joint[r].forEach((a,i) => joint[s].forEach((b,j) => {
      if (a.champion === b.champion) return;
      const x = data.interaction(a.key,b.key,group===1?'vs':'with');
      values[i*width+j] = x.value ?? 0;
      directions[i*width+j] = x.directions;
    }));
    pairs.push({r,s,width,group,values,directions});
  }
  return {...enemy, ids:data.ids, joint, bound, pairs, allies};
}
type Prepared = ReturnType<typeof preparePool>;

// F(c,S) counts weighted assignments of the role subset S to the first c champions.
// The largest used champion and its role partition that mass into disjoint blocks.
function matchingSampler(p: Prepared, random: ()=>number) {
  const edges = Array.from({length:p.ids.length}, (): {bit:number;r:number;i:number;weight:number}[] => []);
  p.joint.forEach((pool,r) => pool.forEach(({champion,weight},i) =>
    edges[champion].push({bit:1<<r,r,i,weight})));
  const size = 1<<10, f = new Float64Array((edges.length+1)*size);
  f[0] = 1;
  edges.forEach((choices,c) => {
    const k = c*size;
    for (let mask=0; mask<size; mask++) {
      let mass = f[k+mask];
      for (const e of choices) if (mask&e.bit) mass += e.weight*f[k+(mask^e.bit)];
      f[k+size+mask] = mass;
    }
  });
  return (indices:Uint16Array) => {
    let mask = size-1, end = edges.length;
    while (mask) {
      const target = random()*f[end*size+mask];
      let lo=0, hi=end;
      while (lo+1<hi) {
        const mid=(lo+hi)>>>1;
        if (f[mid*size+mask]>target) hi=mid; else lo=mid;
      }
      const k=lo*size;
      let mass=f[k+mask];
      const choice=edges[lo].find(e => {
        if (!(mask&e.bit)) return false;
        mass+=e.weight*f[k+(mask^e.bit)];
        return target<mass;
      });
      if (!choice) throw new SamplingLimitError('Could not resolve weighted matching. No partial results returned.');
      indices[choice.r]=choice.i;
      mask^=choice.bit;
      end=lo;
    }
  };
}

export async function analyzePool(p:Prepared, seed:number,
  checkpoint:(done:number,total:number)=>Promise<void>, simulate=false):Promise<SimulationResult> {
  const exact=!simulate && p.bound<=POOL_EXACT_LIMIT;
  const limit=exact?p.bound:ANALYSIS_SAMPLES;
  const scores=new Float64Array(limit), weights=exact?new Float64Array(limit):undefined;
  const teams=new Uint16Array(limit*5), allyTeams=new Uint16Array(limit*5);
  const indices=new Uint16Array(10), drawn=new Uint16Array(10);
  const counts=[new Float64Array(3),new Float64Array(3),new Float64Array(3)];
  const sums=new Float64Array(3), parts=new Float64Array(3);
  let state=(seed^0x3b01da7a)>>>0;
  function random(){
    state=(state+0x6D2B79F5)>>>0;
    let t=state;
    t=Math.imul(t^t>>>15,t|1);
    t^=t+Math.imul(t^t>>>7,t|61);
    return ((t^t>>>14)>>>0)/4294967296;
  }
  function pick(r:number,pool:PoolChoice[]){
    // Keep the original uniform mapping and random stream for custom allies.
    if(r<5 && p.allies.population[r].source) return Math.floor(random()*pool.length);
    const u=random(), cdf=r<5?p.allies.cdf[r]:p.cdf[r-5];
    let lo=0,hi=cdf.length-1;
    while(lo<hi){const mid=(lo+hi)>>>1;if(cdf[mid]>u)hi=mid;else lo=mid+1;}
    return lo;
  }
  let attempts=0,N=0,mass=0,directDraws=0;
  let direct:ReturnType<typeof matchingSampler>|undefined;
  outer: while ((exact?attempts:N)<limit) {
    if (attempts%8192===0) await checkpoint(exact?attempts:N,limit);
    if (!exact && attempts===4096 && N<512) direct=matchingSampler(p,random);
    if (attempts>=2_000_000) throw new SamplingLimitError('Legal matchups exist but the sampling budget was exhausted. No partial results returned.');
    let code=attempts++, w=1;
    if (direct) {direct(indices); directDraws++;}
    for (let r=0;r<10;r++) {
      const pool=p.joint[r];
      if (exact) {
        indices[r]=code%pool.length;
        code=Math.floor(code/pool.length);
        w*=pool[indices[r]].weight;
      } else if (!direct) indices[r]=pick(r,pool);
      drawn[r]=pool[indices[r]].champion;
      for(let j=0;j<r;j++) if(drawn[j]===drawn[r]) continue outer;
    }
    parts.fill(0);
    for (const pair of p.pairs) {
      const k=indices[pair.r]*pair.width+indices[pair.s];
      parts[pair.group]+=pair.values[k];
      counts[pair.group][pair.directions[k]]+=w;
    }
    for(let r=0;r<5;r++){allyTeams[5*N+r]=drawn[r];teams[5*N+r]=drawn[r+5];}
    scores[N]=(parts[0]-parts[2]+parts[1])*2/45;
    for(let j=0;j<3;j++) sums[j]+=w*parts[j];
    if(weights) weights[N]=w;
    mass+=w;
    N++;
  }
  await checkpoint(limit,limit);
  const values=scores.subarray(0,N), normalized=weights?.subarray(0,N);
  if(normalized) for(let i=0;i<N;i++) normalized[i]/=mass;
  const symmetric=symmetricPools(p.joint);
  if(symmetric){
    sums[0]=sums[2]=(sums[0]+sums[2])/2;
    sums[1]=0;
    for(let i=0;i<3;i++) counts[0][i]=counts[2][i]=(counts[0][i]+counts[2][i])/2;
  }
  const stats=symmetric?describeSymmetric(values,normalized):normalized?describeWeightedScores(values,normalized):describeScores(values);
  const [allies,matchups,enemies]=[sums[0],sums[1],-sums[2]].map(v=>v/mass*2/45);
  const overall=Float64Array.from(counts[0],(v,i)=>v+counts[1][i]+counts[2][i]);
  const acceptance=exact?mass/p.joint.reduce((n,pool)=>n*pool.reduce((s,x)=>s+x.weight,0),1):N/attempts;
  return {...stats,...(symmetric?{symmetric:true}:{}),method:exact?'exact':'monte-carlo',N,seed,attempts,rejects:attempts-N,acceptance,directDraws,
    championIds:p.ids, teams:teams.subarray(0,5*N),allyTeams:allyTeams.subarray(0,5*N),scores:values,weights:normalized,
    contributions:{allies,matchups,enemies,sum:allies+matchups+enemies},population:p.population,allyPopulation:p.allies.population,
    coverage:{allies:coverage(counts[0],mass),matchups:coverage(counts[1],mass),enemies:coverage(counts[2],mass),overall:coverage(overall,mass)}};
}
