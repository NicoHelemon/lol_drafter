import {rankSearch,compareMeans} from './searchRanking';
import {UnstableMoments} from '../projection/moments';
import {weightedQuantiles} from './weighted';
import {ROLES,type Pick,type Role,type RoleCatalogue} from '../domain/types';
import {ANALYSIS_MIN_GAMES,AnalysisCorpus,hasLegalTeam,NoLegalTeamsError,prepareAnalysis,prepareEnemyPopulation,type AnalysisInput,type Coverage,type PreparedAnalysis} from './model';
import {combinationBound,ExactAnalysis,EXACT_MAX_COMBINATIONS} from './exact';
import {Simulation,type SimulationResult} from './simulation';
import {seatPool,type AnalysisTeam} from './teams';

export type Diversity='overall'|'balanced'|'high';
export interface SearchInput {emptyProfiles?:Role[];pools:Record<Role,string[]>;locks:Partial<Record<Role,string>>;bans:string[];enemy:AnalysisInput['enemy'];seed:number}
export interface SearchMetrics {mean:number;standardDeviation:number;q10:number;median:number;q90:number;worst10Average:number;favorable:number;N:number;method:'exact'|'monte-carlo';standardError:number;coverage:SimulationResult['coverage'];contributions:SimulationResult['contributions']}
export interface CompositionRecommendation extends SearchMetrics {picks:Pick[];id:string}
export interface SearchResult {
  lists?: Record<Diversity, string[]>;
  complete: boolean;
  recommendations: CompositionRecommendation[];
  explored: number;
  feasible: number;
  finalists: number;
  exact: boolean;
  seed: number;
  stages: { phase: string; candidates: number; scenarios: number; ms: number }[];
  conditionalFallbacks: number;
  initialScenarios: number;
  warnings: string[];
}
export type SearchPhase = 'generating' | 'exploring' | 'refining' | 'finalizing';
export interface SearchHooks {
  publish?: (result: SearchResult) => void;
  check: () => void;
  yield: () => Promise<void>;
  progress: (phase: SearchPhase, done: number, total: number) => void;
  selection?: (phase: 'refining' | 'finalizing', picks: Pick[][]) => void;
}
export const MAX_SEARCH_COMPOSITIONS=1000000;
export const MAX_SEARCH_CARTESIAN=2000000;
const SCALE=2/45;
const defaults:SearchHooks={check:()=>{},yield:()=>new Promise(resolve=>setTimeout(resolve,0)),progress:()=>{}};
const numeric=(a:string,b:string)=>Number(a)-Number(b);
export function searchInput(team:AnalysisTeam,bans:string[],enemy:AnalysisInput['enemy'],seed:number):SearchInput {
 const emptyProfiles=ROLES.filter(r=>team.seats[r].player&&!team.seats[r].fixed&&!seatPool(team.seats[r],r).length);
 return {emptyProfiles,pools:Object.fromEntries(ROLES.map(r=>[r,[...seatPool(team.seats[r],r)]])) as SearchInput['pools'],locks:Object.fromEntries(ROLES.flatMap(r=>team.seats[r].fixed!==undefined?[[r,team.seats[r].fixed]]:[])),bans:[...bans],enemy,seed};
}
// Decide anonymity before exclusions. An exhausted custom pool must stay empty.
export function anonymousAlly(input:SearchInput,role:Role){
 return !input.locks[role] && !input.pools[role].length && !input.emptyProfiles?.includes(role);
}
export function searchKey(snapshot:string|undefined,input:SearchInput){
 return JSON.stringify([snapshot,input.seed,[...input.bans].sort(numeric),ROLES.map(r=>input.locks[r]!==undefined?['fixed',input.locks[r]]:anonymousAlly(input,r)?['general']:['pool',[...new Set(input.pools[r])].sort(numeric)]),ROLES.map(r=>{const p=input.enemy?.[r];return !p||p.kind==='general'?['general']:p.kind==='fixed'?['fixed',p.championId]:['pool',[...new Set(p.champions)].sort(numeric)];})]);
}
export function searchPools(input:SearchInput){
 const fixed=ROLES.flatMap(r=>input.enemy?.[r]?.kind==='fixed'?[input.enemy[r].championId]:[]),blocked=new Set([...input.bans,...fixed]);
 return ROLES.map(r=>[...new Set(input.locks[r]!==undefined?[input.locks[r]!]:input.pools[r])].filter(id=>!blocked.has(id)).sort(numeric));
}
export const searchBound=(input:SearchInput)=>searchPools(input).reduce((n,p)=>n*p.length,1);
export function validatePoolInput(input:SearchInput,ids:Set<string>){
 if(ROLES.some(r=>!Array.isArray(input.pools[r])||input.pools[r].some(id=>!ids.has(id))))throw Error('Invalid allied candidate pool');
 const locks=ROLES.flatMap(role=>input.locks[role]!==undefined?[{role,championId:input.locks[role]!}]:[]);
 if(locks.some(p=>!ids.has(p.championId))||new Set(locks.map(p=>p.championId)).size!==locks.length)throw Error('Locked picks must be different champions');
 if(input.bans.length>10||new Set(input.bans).size!==input.bans.length||input.bans.some(id=>!ids.has(id)))throw Error('Choose up to ten different bans');
 if(locks.some(p=>input.bans.includes(p.championId)))throw Error('A locked ally is banned');
 const fixed=ROLES.flatMap(r=>input.enemy?.[r]?.kind==='fixed'?[input.enemy[r].championId]:[]);
 if(new Set(fixed).size!==fixed.length||fixed.some(id=>!ids.has(id)||input.bans.includes(id)||locks.some(p=>p.championId===id)))throw Error('Fixed enemies conflict with a ban, a lock or another fixed enemy');
 for(const r of ROLES){const p=input.enemy?.[r];if(!p)continue;if(!['general','pool','fixed'].includes(p.kind)||p.kind==='pool'&&(!Array.isArray(p.champions)||!p.champions.length||p.champions.some(id=>!ids.has(id))||new Set(p.champions).size!==p.champions.length))throw Error('Every custom enemy pool needs different valid champions');}
 if(!Number.isInteger(input.seed)||input.seed<0||input.seed>0xffffffff)throw Error('Use a whole seed between 0 and 4294967295');
 if(input.emptyProfiles?.length)throw Error('Add candidates to the imported allied profile or remove it.');
 const pools=searchPools(input);if(pools.some((p,r)=>!p.length&&!anonymousAlly(input,ROLES[r])))throw Error('Each unlocked allied role needs an available candidate pool');
}
export function validateSearchInput(input:SearchInput,ids:Set<string>){
 validatePoolInput(input,ids);
 if(ROLES.some(r=>anonymousAlly(input,r)))throw Error('Best compositions requires five custom allied pools.');
 if(searchBound(input)>MAX_SEARCH_CARTESIAN)throw Error('This search is too large. Lock picks or reduce pools; no candidates were truncated.');
}
export function championDistance(a:Pick[],b:Pick[]){const ids=new Set(a.map(p=>p.championId));return 5-b.filter(p=>ids.has(p.championId)).length;}
const rowID = (row: CompositionRecommendation) => row.id;
export function compareRecommendations(a: CompositionRecommendation, b: CompositionRecommendation) {
  return compareMeans(a.mean, b.mean, a, b, rowID);
}
/** Greedy mean-first diversity is a display selection, never a new statistical score. */
export function diverseRecommendations(rows:CompositionRecommendation[],mode:Diversity,limit=5){
 const sorted=[...rows].sort(compareRecommendations);if(mode==='overall')return sorted.slice(0,limit);
 const distance=mode==='balanced'?2:3,selected:CompositionRecommendation[]=[];
 for(const row of sorted){if(selected.every(p=>championDistance(row.picks,p.picks)>=distance))selected.push(row);if(selected.length===limit)break;}return selected;
}
export interface Space {keys:number[];champions:number[];ids:string[];teams:Uint16Array;constants:Float64Array;missing:Uint8Array;one:Uint8Array;count:number;feasible:number;enemy:PreparedAnalysis}
/** A base population excludes only fixed allied locks and bans; each A conditions it further. */
export function prepareSearchPopulation(data:AnalysisCorpus,input:SearchInput):PreparedAnalysis {
 const {pools,cdf,population}=prepareEnemyPopulation(data,new Set([...input.bans,...Object.values(input.locks) as string[]]),input.enemy),synergies:PreparedAnalysis['synergies']=[];
 for(let r=0;r<5;r++)for(let s=r+1;s<5;s++){const width=pools[s].length,values=new Float64Array(pools[r].length*width),directions=new Uint8Array(values.length);for(let i=0;i<pools[r].length;i++)for(let j=0;j<width;j++){if(pools[r][i].champion===pools[s][j].champion)continue;const v=data.interaction(pools[r][i].key,pools[s][j].key,'with'),k=i*width+j;values[k]=v.value??0;directions[k]=v.directions;}synergies.push({r,s,width,values,directions});}
 return {ids:data.ids,pools,cdf,population,synergies,ally:0,allyCoverage:new Uint8Array(3),cross:pools.map(p=>new Float64Array(p.length)),crossCoverage:pools.map(p=>new Uint8Array(p.length*3))};
}
async function generate(data:AnalysisCorpus,input:SearchInput,h:SearchHooks):Promise<Space>{
 const enemy=prepareSearchPopulation(data,input),lists=searchPools(input),ids:string[]=[],keys:number[]=[],champions:number[]=[],pools=lists.map((pool,r)=>pool.map(id=>{const c=keys.length;ids.push(id);keys.push(data.keyIndex(id,ROLES[r]));champions.push(data.championIndex(id));return c;}));
 const bound=searchBound(input),capacity=Math.min(MAX_SEARCH_COMPOSITIONS,bound),teams=new Uint16Array(capacity*5),constants=new Float64Array(capacity),missing=new Uint8Array(capacity),one=new Uint8Array(capacity),C=keys.length;
 const values=new Float64Array(C*C),m=new Uint8Array(C*C),o=new Uint8Array(C*C);
 for(let r=0;r<5;r++)for(let s=r+1;s<5;s++)for(const a of pools[r])for(const b of pools[s]){if(champions[a]===champions[b])continue;const v=data.interaction(keys[a],keys[b],'with'),k=a*C+b;values[k]=v.value??0;m[k]=v.directions===0?1:0;o[k]=v.directions===1?1:0;}
 const chosen:number[]=[],used=new Set<number>();let count=0,feasible=0,lastYield=performance.now();
 function* visit(r:number):Generator<number[]>{if(r===5){yield [...chosen];return;}for(const c of pools[r])if(!used.has(champions[c])){chosen[r]=c;used.add(champions[c]);yield* visit(r+1);used.delete(champions[c]);}}
 // After excluding at most five allies, five choices on every role guarantee a matching.
 const guaranteed=enemy.pools.every(p=>p.length>=10);
 for(const team of visit(0)){
  if(count===capacity)throw Error('More than 1,000,000 legal allied compositions. Lock picks or reduce pools; no results were truncated.');
  teams.set(team,count*5);
  const possible=guaranteed||hasLegalTeam(enemy.pools.map(p=>p.filter(c=>!team.some(j=>champions[j]===c.champion))));
  if(possible){feasible++;for(let r=0;r<5;r++)for(let s=r+1;s<5;s++){const k=team[r]*C+team[s];constants[count]+=values[k];missing[count]+=m[k];one[count]+=o[k];}}else constants[count]=NaN;
  count++;if(count%1024===0&&performance.now()-lastYield>25){lastYield=performance.now();h.progress('generating',count,bound);h.check();await h.yield();}
 }
 if(!count||!feasible)throw new NoLegalTeamsError('No legal pair of allied and enemy compositions remains. Check pools, locks, fixed enemies and bans.');
 return {keys,champions,ids,teams:teams.subarray(0,count*5),constants:constants.subarray(0,count),missing:missing.subarray(0,count),one:one.subarray(0,count),count,feasible,enemy};
}
interface Scenarios {teams:Uint16Array;weights?:Float64Array;N:number;exact:boolean}
async function scenarios(prepared:PreparedAnalysis,N:number,seed:number,exact:boolean,h:SearchHooks):Promise<Scenarios>{
 const engine=exact?new ExactAnalysis(prepared,seed):new Simulation(prepared,seed,N);
 while(!engine.done){h.check();engine.step(5000);await h.yield();}
 if(engine instanceof ExactAnalysis){const r=engine.finish();return {teams:r.teams,weights:r.weights,N:r.N,exact:true};}
 return {teams:engine.teams,N:engine.N,exact:false};
}
// Keep one common set of opponents. Materialise champion-role columns on
// first use, reusing the oldest unpinned slot when the cache is full.
async function factors(data: AnalysisCorpus, s: Space, b: Scenarios, indices: number[], h: SearchHooks) {
  const candidates = new Set<number>();
  for (const i of indices) for (let r = 0; r < 5; r++) candidates.add(s.teams[i * 5 + r]);
  const N = b.N,
    W = data.ids.length,
    capacity = Math.min(64, candidates.size);
  const F = new Float64Array(capacity * N),
    hit = new Uint8Array(F.length),
    missing = new Uint8Array(F.length),
    one = new Uint8Array(F.length);
  const E = new Float64Array(N),
    Em = new Uint8Array(N),
    Eo = new Uint8Array(N);
  const columns = new Map<number, number>();
  let last = performance.now();
  for (let j = 0; j < N; j++) {
    for (let r = 0; r < 5; r++)
      for (let t = r + 1; t < 5; t++) {
        const v = data.interaction(r * W + b.teams[j * 5 + r], t * W + b.teams[j * 5 + t], 'with');
        E[j] -= v.value ?? 0;
        if (v.directions === 0) Em[j]++;
        else if (v.directions === 1) Eo[j]++;
      }
    if (j % 2048 === 0 && performance.now() - last > 20) {
      await h.yield();
      h.check();
      last = performance.now();
    }
  }
  const cross = new Float64Array(data.width),
    cm = new Uint8Array(data.width),
    co = new Uint8Array(data.width);
  function offsets(i: number) {
    const team = s.teams.subarray(i * 5, i * 5 + 5);
    return Array.from(team, (c) => {
      const saved = columns.get(c);
      if (saved !== undefined) return saved;
      let start = columns.size * N;
      if (columns.size === capacity) {
        for (const [old, offset] of columns)
          if (!team.includes(old)) {
            start = offset;
            columns.delete(old);
            break;
          }
      }
      columns.set(c, start);
      for (const pool of s.enemy.pools)
        for (const p of pool) {
          const v = data.interaction(s.keys[c], p.key, 'vs');
          cross[p.key] = v.value ?? 0;
          cm[p.key] = v.directions === 0 ? 1 : 0;
          co[p.key] = v.directions === 1 ? 1 : 0;
        }
      for (let j = 0; j < N; j++) {
        let sum = 0,
          m = 0,
          o = 0,
          blocked = 0;
        for (let r = 0; r < 5; r++) {
          const enemy = b.teams[j * 5 + r],
            k = r * W + enemy;
          sum += cross[k];
          m += cm[k];
          o += co[k];
          if (s.champions[c] === enemy) blocked = 1;
        }
        const k = start + j;
        F[k] = sum;
        missing[k] = m;
        one[k] = o;
        hit[k] = blocked;
      }
      return start;
    });
  }
  return { F, hit, missing, one, E, Em, Eo, N, offsets };
}
interface Row {index:number;mean:number;q10?:number;worst10Average?:number}
function picks(s:Space,i:number):Pick[]{return ROLES.map((role,r)=>({role,championId:s.ids[s.teams[i*5+r]]}));}
const inputFor=(s:Space,i:number,input:SearchInput,seed:number):AnalysisInput=>({picks:picks(s,i),bans:input.bans,enemy:input.enemy,seed});
function top(rows:Row[],s:Space,meanCount:number,spreadCount:number,robust=false){
 const distance=(a:number,b:number)=>{let common=0;for(let r=0;r<5;r++)for(let t=0;t<5;t++)if(s.champions[s.teams[a*5+r]]===s.champions[s.teams[b*5+t]])common++;return 5-common;};
 const rowId=(row:Row)=>picks(s,row.index).map(p=>p.championId).join(':');
 const sorted=[...rows].sort((a,b)=>compareMeans(a.mean,b.mean,a,b,rowId)),selected=new Set(sorted.slice(0,meanCount).map(r=>r.index));
 for(const minimum of [2,3]){const kept:number[]=[];for(const r of sorted){if(kept.every(i=>distance(r.index,i)>=minimum)){kept.push(r.index);selected.add(r.index);}if(kept.length===spreadCount)break;}}
 if(robust)for(const metric of ['q10','worst10Average'] as const)for(const r of [...rows].sort((a,b)=>(b[metric]??-Infinity)-(a[metric]??-Infinity)||a.index-b.index).slice(0,10))selected.add(r.index);
 return [...selected];
}
function coverage(m:number,o:number,n:number):Coverage{return {missing:m,one:o,two:n-m-o,total:n,knownFraction:1-m/n};}
/** Weighted left quantiles and partial tail mass, matching the existing 2A convention. */
export function summarizeSearchScores(scores:Float64Array,weights?:Float64Array):{mean:number;standardDeviation:number;q10:number;median:number;q90:number;worst10Average:number;favorable:number}{
 if(weights?.every(w=>w===weights[0]))return summarizeSearchScores(scores);
 const total=weights?weights.reduce((a,b)=>a+b,0):scores.length;let mean=0,m2=0,mass=0,positive=0;
 for(let i=0;i<scores.length;i++){const w=weights?.[i]??1,x=scores[i],d=x-mean;mass+=w;mean+=w/mass*d;m2+=w*d*(x-mean);if(x>0)positive+=w;}
 const moments={mean,standardDeviation:Math.sqrt(Math.max(0,m2/total)),favorable:positive/total};
 if(weights)return {...moments,...weightedQuantiles(scores,weights)};
 const sorted=scores.slice().sort(),q=(p:number)=>sorted[Math.max(0,Math.ceil(p*sorted.length)-1)];
 let remaining=.1*total,tail=0;
 for(const x of sorted){const part=Math.min(remaining,1);tail+=part*x;remaining-=part;if(remaining<=0)break;}
 return {...moments,q10:q(.1),median:q(.5),q90:q(.9),worst10Average:tail/(.1*total)};
}
async function conditional(data:AnalysisCorpus,s:Space,i:number,input:SearchInput,N:number,seed:number,h:SearchHooks):Promise<SimulationResult>{
 const p=prepareAnalysis(data,inputFor(s,i,input,seed)),engine=combinationBound(p)<=EXACT_MAX_COMBINATIONS?new ExactAnalysis(p,seed):new Simulation(p,seed,N);
 while(!engine.done){h.check();engine.step();await h.yield();}return engine.finish();
}
export async function findBestCompositions(
  data: AnalysisCorpus,
  input: SearchInput,
  hooks: Partial<SearchHooks> = {},
): Promise<SearchResult> {
  const h = { ...defaults, ...hooks };
  h.check();
  validateSearchInput(input, new Set(data.ids));
  const stages: SearchResult['stages'] = [],
    warnings: string[] = [];
  let conditionalFallbacks = 0;
  let t = performance.now();
  h.progress('generating', 0, searchBound(input));
  const s = await generate(data, input, h);
  stages.push({ phase: 'generation', candidates: s.count, scenarios: 0, ms: performance.now() - t });
  h.check();
  const all = Array.from({ length: s.count }, (_, i) => i).filter((i) => Number.isFinite(s.constants[i])),
    bound = combinationBound(s.enemy);
  // Count the actual legal support before deciding: a Cartesian bound can
  // substantially overestimate exact work when flex picks collide.
  h.progress('exploring', 0, all.length);
  const enumerated =
    bound <= EXACT_MAX_COMBINATIONS ? await scenarios(s.enemy, bound, input.seed, true, h) : undefined;
  const explorationSize = all.length <= 4000 ? 5000 : all.length <= 8000 ? 2500 : 1000;
  const exhaustiveLegacy =
    !!enumerated && (all.length * enumerated.N <= 20000000 || enumerated.N <= explorationSize);
  const initialN = exhaustiveLegacy ? enumerated!.N : explorationSize;
  let ranking: Awaited<ReturnType<typeof rankSearch>> | undefined;
  const started = performance.now();
  try {
    ranking = await rankSearch(data, s, all, (i) => inputFor(s, i, input, input.seed), h);
    stages.push({
      phase: 'exact ranking',
      candidates: s.feasible,
      scenarios: 0,
      ms: performance.now() - started,
    });
  } catch (e) {
    if (!(e instanceof UnstableMoments)) throw e;
    // Never reuse a partial order. The original exploration is the fallback.
    all.sort((a, b) => a - b);
    warnings.push('Exact conditional means were numerically unstable. Used the original search procedure.');
  }
  h.check();
  const recommendations: CompositionRecommendation[] = [];
  const sorted = () => [...recommendations].sort(compareRecommendations);
  function result(complete: boolean): SearchResult {
    return {
      recommendations: sorted(),
      lists: ranking?.lists,
      complete,
      explored: s.count,
      feasible: s.feasible,
      finalists: ranking?.parts.size ?? recommendations.length,
      exact: !!ranking || exhaustiveLegacy,
      seed: input.seed,
      stages: [...stages],
      conditionalFallbacks,
      initialScenarios: ranking ? 0 : initialN,
      warnings: [...warnings],
    };
  }
  async function evaluate(
    indices: number[],
    N: number,
    seed: number,
    phase: SearchPhase,
    detailed: boolean,
    exactPhase = false,
  ): Promise<{ rows: Row[] }> {
    const start = performance.now();
    h.progress(phase, 0, indices.length);
    const base =
        enumerated && (exactPhase || enumerated.N <= N)
          ? enumerated
          : await scenarios(s.enemy, N, seed, exactPhase, h),
      b = await factors(data, s, base, indices, h),
      rows: Row[] = [],
      scores = new Float64Array(base.N),
      weights = base.weights ? new Float64Array(base.N) : undefined;
    let yielded = performance.now();
    for (let position = 0; position < indices.length; position++) {
      const i = indices[position],
        offsets = b.offsets(i);
      let count = 0,
        mass = 0,
        mean = 0,
        crossSum = 0,
        enemySum = 0,
        mm = 0,
        mo = 0,
        em = 0,
        eo = 0;
      const [p0, p1, p2, p3, p4] = offsets;
      for (let j = 0; j < b.N; j++) {
        if (b.hit[p0 + j] | b.hit[p1 + j] | b.hit[p2 + j] | b.hit[p3 + j] | b.hit[p4 + j]) continue;
        const cross = b.F[p0 + j] + b.F[p1 + j] + b.F[p2 + j] + b.F[p3 + j] + b.F[p4 + j],
          x = (s.constants[i] + cross + b.E[j]) * SCALE,
          w = base.weights?.[j] ?? 1;
        mass += w;
        mean += (w / mass) * (x - mean);
        if (detailed) {
          scores[count] = x;
          if (weights) weights[count] = w;
          crossSum += w * cross;
          enemySum += w * b.E[j];
          mm +=
            w *
            (b.missing[p0 + j] + b.missing[p1 + j] + b.missing[p2 + j] + b.missing[p3 + j] + b.missing[p4 + j]);
          mo += w * (b.one[p0 + j] + b.one[p1 + j] + b.one[p2 + j] + b.one[p3 + j] + b.one[p4 + j]);
          em += w * b.Em[j];
          eo += w * b.Eo[j];
        }
        count++;
      }
      // Feasibility was checked independently. Low compatibility triggers conditioning,
      // never an impossible classification or an arbitrary penalty in the ranking.
      let metric: SearchMetrics | undefined;
      if (!base.exact && (count < Math.min(100, base.N * 0.1) || (detailed && N >= 100000 && count < 20000))) {
        const r = await conditional(
          data,
          s,
          i,
          input,
          detailed ? N : Math.max(1000, N),
          (seed ^ 0x85ebca6b) >>> 0,
          h,
        );
        conditionalFallbacks++;
        mean = r.mean;
        metric = {
          mean: r.mean,
          standardDeviation: r.standardDeviation,
          q10: r.q10,
          median: r.median,
          q90: r.q90,
          worst10Average: r.worst10Average,
          favorable: r.favorable,
          N: r.N,
          method: r.method,
          coverage: r.coverage,
          contributions: r.contributions,
          standardError: r.method === 'exact' ? 0 : r.standardDeviation / Math.sqrt(r.N),
        };
      } else if (!count)
        throw Error('A feasible composition has no compatible scenario. Retry with different constraints.');
      if (detailed && !metric) {
        const stats = summarizeSearchScores(scores.slice(0, count), weights?.slice(0, count)),
          ac = coverage(s.missing[i], s.one[i], 10),
          mc = coverage(mm / mass, mo / mass, 25),
          ec = coverage(em / mass, eo / mass, 10);
        metric = {
          ...stats,
          N: count,
          method: base.exact ? 'exact' : 'monte-carlo',
          standardError: base.exact ? 0 : stats.standardDeviation / Math.sqrt(count),
          coverage: {
            allies: ac,
            matchups: mc,
            enemies: ec,
            overall: coverage(ac.missing + mc.missing + ec.missing, ac.one + mc.one + ec.one, 45),
          },
          contributions: {
            allies: s.constants[i] * SCALE,
            matchups: (crossSum / mass) * SCALE,
            enemies: (enemySum / mass) * SCALE,
            sum: (s.constants[i] + crossSum / mass + enemySum / mass) * SCALE,
          },
        };
      }
      if (phase !== 'finalizing')
        rows.push({
          index: i,
          mean: metric?.mean ?? mean,
          q10: metric?.q10,
          worst10Average: metric?.worst10Average,
        });
      if (metric && phase === 'finalizing') {
        const ps = picks(s, i),
          parts = ranking?.parts.get(i);
        if (parts) metric = { ...metric, mean: parts.sum, contributions: parts, standardError: 0 };
        recommendations.push({ ...metric, picks: ps, id: ps.map((p) => p.championId).join(':') });
        if (h.publish && ranking?.ends.has(position + 1) && position + 1 < indices.length) {
          h.check();
          h.publish(result(false));
          await h.yield();
          h.check();
        }
      }
      if (performance.now() - yielded > 12) {
        h.progress(phase, position + 1, indices.length);
        h.check();
        await h.yield();
        yielded = performance.now();
      }
    }
    h.progress(phase, indices.length, indices.length);
    stages.push({ phase, candidates: indices.length, scenarios: base.N, ms: performance.now() - start });
    return { rows };
  }
  let finalists: number[];
  if (ranking) finalists = [...ranking.parts.keys()];
  else {
    const first = await evaluate(
      all,
      initialN,
      (input.seed ^ 0x9e3779b9) >>> 0,
      'exploring',
      false,
      exhaustiveLegacy,
    );
    if (exhaustiveLegacy) finalists = top(first.rows, s, 50, 50);
    else {
      const survivors = top(first.rows, s, 500, 50);
      h.selection?.(
        'refining',
        survivors.map((i) => picks(s, i)),
      );
      const refined = await evaluate(survivors, 5000, (input.seed ^ 0x243f6a88) >>> 0, 'refining', true);
      finalists = top(refined.rows, s, 50, 25, true);
      warnings.push(
        'Approximate search: promising candidates were shortlisted by mean advantage. Global optimality is not guaranteed.',
      );
    }
  }
  h.selection?.(
    'finalizing',
    finalists.map((i) => picks(s, i)),
  );
  await evaluate(finalists, 100000, (input.seed ^ 0xb7e15162) >>> 0, 'finalizing', true, !!enumerated);
  h.check();
  if (conditionalFallbacks)
    warnings.push(
      'Rare compatible scenarios were evaluated conditionally. No feasible composition was discarded for having no sampled opponent.',
    );
  return result(true);
}
/** Loading needs every supplied ally-role row, including exotic locked picks. */
export function searchLoadingInput(input:SearchInput,catalogue?:RoleCatalogue):AnalysisInput{
 const picks=ROLES.flatMap(role=>{
  const ids=anonymousAlly(input,role)
   ? catalogue?.entries.filter(e=>e.role===role&&e.games>=ANALYSIS_MIN_GAMES).map(e=>e.championId)??[]
   : [...new Set([...input.pools[role],...(input.locks[role]?[input.locks[role]!]:[])])];
  return ids.map(championId=>({role,championId}));
 });
 return {picks,bans:input.bans,enemy:input.enemy,seed:input.seed};
}
