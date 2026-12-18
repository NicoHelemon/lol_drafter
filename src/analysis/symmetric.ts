import {histogramIndex, type HistogramBin} from './simulation';

// Each matchup puts half its mass at each sign of |D|. The worst tenth is
// therefore the largest fifth of magnitudes, with the negative sign.
export function describeSymmetric(scores:Float64Array,weights?:Float64Array){
  const bins=new Map<number,HistogramBin>();
  let total=0,correction=0,second=0,neutral=0,zeroCorrection=0;
  for(let i=0;i<scores.length;i++){
    const x=Math.abs(scores[i]),w=weights?.[i]??1;
    const adjusted=w-correction,next=total+adjusted;
    correction=(next-total)-adjusted;
    total=next;
    second+=w*x*x;

    if(!x){
      const part=w-zeroCorrection,sum=neutral+part;
      zeroCorrection=(sum-neutral)-part;
      neutral=sum;
    }
    const index=histogramIndex(x);
    const bin=bins.get(index)??{index,count:0,zero:0,mass:0,zeroMass:0};
    bin.count++;
    bin.mass+=w;
    if(!x){bin.zero++;bin.zeroMass!+=w;}
    bins.set(index,bin);
  }
  // Counts and mass (including the neutral atom) are divided equally between sides.
  const histogram=[...bins.values()].flatMap(bin=>{
    const positive={...bin,count:bin.count/2,zero:bin.zero/2,mass:bin.mass/(2*total),zeroMass:bin.zeroMass!/(2*total)};
    return [{...positive,index:-1-bin.index},positive];
  }).sort((a,b)=>a.index-b.index);
  const order=weights?Uint32Array.from(scores,(_,i)=>i).sort((a,b)=>Math.abs(scores[b])-Math.abs(scores[a])):undefined;
  const magnitudes=order?undefined:scores.map(Math.abs).sort();
  const target=total/5;
  let prefix=0,tail=0,q90=0;
  correction=0;
  for(let j=0;j<scores.length;j++){
    const i=order?.[j]??scores.length-1-j;
    q90=magnitudes?magnitudes[i]:Math.abs(scores[i]);
    const weight=weights?.[i]??1;
    const adjusted=weight-correction,next=prefix+adjusted;
    correction=(next-prefix)-adjusted;
    if(target-next<=4*Number.EPSILON*target){
      tail+=(target-prefix)*q90;
      break;
    }
    tail+=weight*q90;
    prefix=next;
  }
  const variance=second/total,favorable=(total-neutral)/(2*total);
  return {histogram,mean:0,median:0,variance,standardDeviation:Math.sqrt(variance),
    q10:-q90||0,q90,worst10Average:-tail/target||0,favorable,unfavorable:favorable,neutral:neutral/total};
}
