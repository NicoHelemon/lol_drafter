import {type Coverage,type PreparedAnalysis} from './model';
import {describeScores,histogramIndex,type HistogramBin,type SimulationResult} from './simulation';

/** Bound the whole Cartesian product, not just legal leaves, including on mobile. */
export const EXACT_MAX_COMBINATIONS=50000;
export const combinationBound=(p:PreparedAnalysis)=>p.pools.reduce((n,pool)=>n*pool.length,1);
export function describeWeightedScores(scores:Float64Array,weights:Float64Array){
 if(!scores.length||scores.length!==weights.length)throw Error('Invalid weighted distribution');
 const total=weights.reduce((s,w)=>{if(!Number.isFinite(w)||w<=0)throw Error('Invalid probability');return s+w;},0);
 if(!Number.isFinite(total)||total<=0)throw Error('Invalid probability mass');
 if(weights.every(w=>w===weights[0]))return describeScores(scores);
 let mean=0,favorable=0,neutral=0;const bins=new Map<number,HistogramBin>();
 for(let i=0;i<scores.length;i++){
  const x=scores[i];if(!Number.isFinite(x))throw Error('Non-finite analysis score');const w=weights[i]/total;mean+=w*x;if(x>0)favorable+=w;else if(x===0)neutral+=w;
  const index=histogramIndex(x),b=bins.get(index)??{index,count:0,zero:0,mass:0,zeroMass:0};b.count++;b.mass+=w;if(x===0){b.zero++;b.zeroMass!+=w;}bins.set(index,b);
 }
 let variance=0;for(let i=0;i<scores.length;i++)variance+=weights[i]/total*(scores[i]-mean)**2;
 const order=Array.from(scores,(_,i)=>i).sort((a,b)=>scores[a]-scores[b]);
 const q=(p:number)=>{let mass=0,correction=0;for(const i of order){const y=weights[i]-correction,t=mass+y;correction=(t-mass)-y;mass=t;if(mass>=p*total)return scores[i];}return scores[order[order.length-1]];};
 let remaining=.1,tail=0;for(const i of order){const used=Math.min(remaining,weights[i]/total);tail+=used*scores[i];remaining-=used;if(remaining<=0)break;}
 return {mean,variance,standardDeviation:Math.sqrt(variance),q10:q(.1),median:q(.5),q90:q(.9),worst10Average:tail/.1,favorable,neutral,unfavorable:Math.max(0,1-favorable-neutral),histogram:[...bins.values()].sort((a,b)=>a.index-b.index)};
}
function coverage(counts:Float64Array,mass:number):Coverage {
 const missing=counts[0]/mass,one=counts[1]/mass,two=counts[2]/mass,total=missing+one+two;return {missing,one,two,total,knownFraction:(one+two)/total};
}
/** Chunkable exhaustive traversal; weights are conditioned on global champion uniqueness. */
export class ExactAnalysis {
 readonly limit:number;attempts=0;accepted=0;private finished=false;private indices=new Uint16Array(5);private drawn=new Uint16Array(5);
 private scoreValues:number[]=[];private teamValues:number[]=[];private masses:number[]=[];private totalMass=0;private crossSum=0;private enemySum=0;
 private totals:number[];
 private counts={allies:new Float64Array(3),matchups:new Float64Array(3),enemies:new Float64Array(3)};
 constructor(readonly prepared:PreparedAnalysis,readonly seed:number){this.totals=prepared.pools.map(pool=>pool.reduce((s,p)=>s+p.weight,0));this.limit=combinationBound(prepared);if(!this.limit||this.limit>EXACT_MAX_COMBINATIONS)throw Error('Exact enumeration exceeds the bounded limit');}
 get done(){return this.finished;}
 step(budget=5000){
  const p=this.prepared,stop=Math.min(this.limit,this.attempts+budget);
  while(this.attempts<stop){
   this.attempts++;let illegal=false,weight=1;
   for(let r=0;r<5;r++){const i=this.indices[r];this.drawn[r]=p.pools[r][i].champion;weight*=p.pools[r][i].weight/this.totals[r];for(let s=0;s<r;s++)if(this.drawn[r]===this.drawn[s])illegal=true;}
   if(!illegal){
    let cross=0,enemy=0;
    for(let r=0;r<5;r++){const i=this.indices[r];cross+=p.cross[r][i];for(let d=0;d<3;d++)this.counts.matchups[d]+=weight*p.crossCoverage[r][3*i+d];this.teamValues.push(this.drawn[r]);}
    for(const m of p.synergies){const i=this.indices[m.r]*m.width+this.indices[m.s];enemy-=m.values[i];this.counts.enemies[m.directions[i]]+=weight;}
    for(let d=0;d<3;d++)this.counts.allies[d]+=weight*p.allyCoverage[d];
    this.scoreValues.push((p.ally+cross+enemy)*2/45);this.masses.push(weight);this.totalMass+=weight;this.crossSum+=weight*cross;this.enemySum+=weight*enemy;this.accepted++;
   }
   for(let r=4;r>=0;r--){this.indices[r]++;if(this.indices[r]<p.pools[r].length)break;this.indices[r]=0;}
  }
  this.finished=this.attempts===this.limit;return this.done;
 }
 finish():SimulationResult {
  if(!this.done||!this.accepted)throw Error('The exact distribution is incomplete');
  const scores=Float64Array.from(this.scoreValues),weights=Float64Array.from(this.masses,w=>w/this.totalMass),stats=describeWeightedScores(scores,weights),p=this.prepared;
  const allies=p.ally*2/45,matchups=this.crossSum/this.totalMass*2/45,enemies=this.enemySum/this.totalMass*2/45,overall=new Float64Array(3);
  for(let d=0;d<3;d++)overall[d]=this.counts.allies[d]+this.counts.matchups[d]+this.counts.enemies[d];
  return {...stats,method:'exact',N:this.accepted,seed:this.seed,attempts:this.attempts,rejects:this.attempts-this.accepted,acceptance:this.totalMass,championIds:p.ids,teams:Uint16Array.from(this.teamValues),scores,weights,contributions:{allies,matchups,enemies,sum:allies+matchups+enemies},coverage:{allies:coverage(this.counts.allies,this.totalMass),matchups:coverage(this.counts.matchups,this.totalMass),enemies:coverage(this.counts.enemies,this.totalMass),overall:coverage(overall,this.totalMass)},population:p.population};
 }
}
