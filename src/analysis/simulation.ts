import {ANALYSIS_SAMPLES,SamplingLimitError,type Coverage,type PreparedAnalysis} from './model';
export const HISTOGRAM_DENOMINATOR=40;
export const HISTOGRAM_WIDTH=1/HISTOGRAM_DENOMINATOR;
export interface HistogramBin {index:number;count:number;zero:number;mass:number;zeroMass?:number}
export function histogramIndex(value:number){
 if(!Number.isFinite(value))throw Error('Non-finite analysis score');
 let index=Math.floor(value*HISTOGRAM_DENOMINATOR);
 // Compare to the actual decimal boundaries, without rounding scores or using an epsilon.
 while(value<index/HISTOGRAM_DENOMINATOR)index--;while(value>=(index+1)/HISTOGRAM_DENOMINATOR)index++;
 return index;
}
export function describeScores(scores:Float64Array){
 if(!scores.length)throw Error('No simulated scores');
 let mean=0,m2=0,positive=0,zero=0;const bins=new Map<number,HistogramBin>();
 for(let i=0;i<scores.length;i++){const x=scores[i],d=x-mean;mean+=d/(i+1);m2+=d*(x-mean);if(x>0)positive++;else if(x===0)zero++;const k=histogramIndex(x),bin=bins.get(k)??{index:k,count:0,zero:0,mass:0};bin.count++;if(x===0)bin.zero++;bins.set(k,bin);}
 const sorted=scores.slice().sort(),q=(p:number)=>sorted[Math.max(0,Math.ceil(p*sorted.length)-1)],variance=Math.max(0,m2/scores.length);
 let tail=0,remaining=scores.length*.1;for(const score of sorted){const part=Math.min(1,remaining);tail+=part*score;remaining-=part;if(remaining<=0)break;}const worst10Average=tail/(scores.length*.1);
 return {worst10Average,mean,variance,standardDeviation:Math.sqrt(variance),q10:q(.1),median:q(.5),q90:q(.9),favorable:positive/scores.length,neutral:zero/scores.length,unfavorable:(scores.length-positive-zero)/scores.length,histogram:[...bins.values()].sort((a,b)=>a.index-b.index).map(b=>({...b,mass:b.count/scores.length}))};
}
function coverage(counts:ArrayLike<number>,total:number):Coverage{return {missing:counts[0]/total,one:counts[1]/total,two:counts[2]/total,knownFraction:(counts[1]+counts[2])/(counts[0]+counts[1]+counts[2]),total:(counts[0]+counts[1]+counts[2])/total};}
export interface SimulationResult extends ReturnType<typeof describeScores> {
 method:'monte-carlo'|'exact';weights?:Float64Array;
 N:number;seed:number;attempts:number;rejects:number;acceptance:number;
 symmetric?:boolean;
 allyPopulation?:PreparedAnalysis['population'];allyTeams?:Uint16Array;directDraws?:number;
 championIds:string[];teams:Uint16Array;scores:Float64Array;
 contributions:{allies:number;matchups:number;enemies:number;sum:number};
 coverage:{allies:Coverage;matchups:Coverage;enemies:Coverage;overall:Coverage};
 population:PreparedAnalysis['population'];
}
/** Chunkable deterministic rejection sampler. Repeated LEGAL teams are deliberately retained. */
export class Simulation {
 readonly scores:Float64Array;readonly teams:Uint16Array;accepted=0;attempts=0;
 private randomState:number;private indices=new Uint16Array(5);private drawn=new Uint16Array(5);
 private counts={allies:new Float64Array(3),matchups:new Float64Array(3),enemies:new Float64Array(3)};
 private crossSum=0;private enemySum=0;private crossCorrection=0;private enemyCorrection=0;
 constructor(readonly prepared:PreparedAnalysis,readonly seed:number,readonly N=ANALYSIS_SAMPLES,readonly maxAttempts=Math.max(1000000,N*100)){
  if(!Number.isInteger(N)||N<1||N>ANALYSIS_SAMPLES)throw Error('Invalid simulation size');this.randomState=seed>>>0;this.scores=new Float64Array(N);this.teams=new Uint16Array(N*5);
 }
 private random(){this.randomState=(this.randomState+0x6D2B79F5)>>>0;let t=this.randomState;t=Math.imul(t^t>>>15,t|1);t^=t+Math.imul(t^t>>>7,t|61);return ((t^t>>>14)>>>0)/4294967296;}
 get done(){return this.accepted===this.N;}
 step(budget=5000){
  const p=this.prepared,stop=Math.min(this.maxAttempts,this.attempts+budget);
  while(!this.done&&this.attempts<stop){
   this.attempts++;
   for(let r=0;r<5;r++){const u=this.random(),cdf=p.cdf[r];let lo=0,hi=cdf.length-1;while(lo<hi){const mid=(lo+hi)>>>1;if(cdf[mid]>u)hi=mid;else lo=mid+1;}this.indices[r]=lo;this.drawn[r]=p.pools[r][lo].champion;}
   let illegal=false;for(let i=0;i<5;i++)for(let j=i+1;j<5;j++)if(this.drawn[i]===this.drawn[j])illegal=true;
   if(illegal)continue;
   let cross=0,enemy=0;
   for(let r=0;r<5;r++){const i=this.indices[r];cross+=p.cross[r][i];for(let d=0;d<3;d++)this.counts.matchups[d]+=p.crossCoverage[r][3*i+d];this.teams[this.accepted*5+r]=this.drawn[r];}
   for(const m of p.synergies){const i=this.indices[m.r]*m.width+this.indices[m.s];enemy-=m.values[i];this.counts.enemies[m.directions[i]]++;}
   for(let d=0;d<3;d++)this.counts.allies[d]+=p.allyCoverage[d];
   this.scores[this.accepted]=(p.ally+cross+enemy)*2/45;
   let y=cross-this.crossCorrection,t=this.crossSum+y;this.crossCorrection=(t-this.crossSum)-y;this.crossSum=t;
   y=enemy-this.enemyCorrection;t=this.enemySum+y;this.enemyCorrection=(t-this.enemySum)-y;this.enemySum=t;
   this.accepted++;
  }
  if(!this.done&&this.attempts>=this.maxAttempts)throw new SamplingLimitError('A legal team exists, but rejection sampling is too inefficient for these pools. No complete result was produced.');
  return this.done;
 }
 finish():SimulationResult {
  if(!this.done)throw Error('The sample is incomplete');
  const stats=describeScores(this.scores),allies=this.prepared.ally*2/45,matchups=this.crossSum/this.N*2/45,enemies=this.enemySum/this.N*2/45;
  const overall=new Float64Array(3);for(let d=0;d<3;d++)overall[d]=this.counts.allies[d]+this.counts.matchups[d]+this.counts.enemies[d];
  return {...stats,method:'monte-carlo',N:this.N,seed:this.seed,attempts:this.attempts,rejects:this.attempts-this.N,acceptance:this.N/this.attempts,championIds:this.prepared.ids,teams:this.teams,scores:this.scores,
   contributions:{allies,matchups,enemies,sum:allies+matchups+enemies},coverage:{allies:coverage(this.counts.allies,this.N),matchups:coverage(this.counts.matchups,this.N),enemies:coverage(this.counts.enemies,this.N),overall:coverage(overall,this.N)},population:this.prepared.population};
 }
}
