import type {PoolChoice} from './model';
import type {SimulationResult} from './simulation';

export interface BanEffect {
  championId: string;
  ally: number;
  enemy: number;
  globalGain: number;
  enemyGain: number;
  after: number;
  score: number;
}
export interface BanDiagnostics {symmetric: boolean; suggestions: BanEffect[]}
export interface Moments {count:number; mass:number; scoreSum:number; squares:number}

export function symmetricPools(joint?: PoolChoice[][]) {
  // Both sides are already sorted by champion ID. Role-wise constants cancel.
  return !!joint && joint.length===10 && joint.slice(0,5).every((pool,r)=>{
    const other=joint[r+5];
    return pool.length===other.length && pool.every((x,i)=>
      x.champion===other[i].champion && x.weight*other[0].weight===other[i].weight*pool[0].weight);
  });
}

function aggregate(rows:Moments[]|undefined, id:number, stride:number):Moments {
  const sum={count:0,mass:0,scoreSum:0,squares:0};
  if(rows) for(let j=id;j<rows.length;j+=stride){
    const row=rows[j];
    sum.count+=row.count;
    sum.mass+=row.mass;
    sum.scoreSum+=row.scoreSum;
    sum.squares+=row.squares;
  }
  return sum;
}

// Near cancellation in exact mode, sum only surviving atoms from the same buffers.
// At most ten champions can occur in more than 99% of the mass.
function retainedMean(result:SimulationResult,id:number,both:boolean) {
  let sum=0,mass=0;
  outer: for(let i=0;i<result.N;i++){
    for(let k=i*5;k<i*5+5;k++){
      if(result.teams[k]===id || (both && result.allyTeams?.[k]===id))continue outer;
    }
    const w=result.weights![i];
    mass+=w;
    sum+=w*result.scores[i];
  }
  return sum/mass;
}

function exclusion(result:SimulationResult,total:number,id:number,b:Moments,a?:Moments) {
  const removed=b.mass+(a?.mass??0),left=total-removed;
  const sum=b.scoreSum+(a?.scoreSum??0);
  const gain=result.weights && left<total*.01
    ? retainedMean(result,id,!!a)-result.mean
    : (removed*result.mean-sum)/left;
  if(result.method==='exact')return {gain,se:0};
  // Influence of the paired difference: keep*(D-meanAfter)/q - (D-mean).
  // Removed rows contribute their full squared residual. The other rows
  // contribute scaled within-group variance and the change in group mean.
  const q=left/total;
  const excludedSquares=b.squares+(a?.squares??0);
  const keptSquares=Math.max(0,result.variance*total-excludedSquares-left*gain*gain);
  const squared=excludedSquares+keptSquares*((1-q)/q)**2+left*gain*gain;
  return {gain,se:Math.sqrt(squared/(total*(total-1)))};
}

// Keep observed support separate from mathematical feasibility. A surviving
// matchup witnesses legality. No survivor in a sample means insufficient data.
export function banEffects(result:SimulationResult,total:number,enemies:Moments[],allies?:Moments[]){
  const effects=[];
  for(let id=0;id<result.championIds.length;id++){
    const size=result.championIds.length;
    const b=aggregate(enemies,id,size);
    if(!b.count)continue;
    const a=aggregate(allies,id,size);
    const remaining=result.N-b.count-a.count;
    if(!remaining)continue;
    const enemy=exclusion(result,total,id,b);
    const global=a.count?exclusion(result,total,id,b,a):enemy;
    effects.push({championId:result.championIds[id],ally:a.mass/total,enemy:b.mass/total,
      allyCount:a.count,enemyCount:b.count,remaining,
      globalGain:global.gain,enemyGain:enemy.gain,after:result.mean+global.gain,
      globalSE:global.se,enemySE:enemy.se,score:Math.min(global.gain,enemy.gain)});
  }
  return effects;
}

export function rankPositiveBans<T extends BanEffect>(effects:T[]){
  return effects.filter(x=>x.score>1e-12)
    .sort((a,b)=>b.score-a.score || Number(a.championId)-Number(b.championId));
}

export function rankBans(effects:ReturnType<typeof banEffects>,sampled:boolean):BanEffect[]{
  return rankPositiveBans(effects.filter(x=>!sampled || (
    x.enemyCount>=100 && x.remaining>=100 &&
    x.globalGain>2.5*x.globalSE && x.enemyGain>2.5*x.enemySE
  )))
    .map(({championId,ally,enemy,globalGain,enemyGain,after,score})=>
      ({championId,ally,enemy,globalGain,enemyGain,after,score}));
}
