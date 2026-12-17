import type {Pair,ShrinkageModel} from './types';
import {adjustedDelta} from './shrinkage';

// Shrink each original direction independently. Missing directions contribute
// zero before consolidation; null still identifies an entirely unobserved pair.
export function consolidateAdjustedDirections(a:number|null,b:number|null,relation:Pair['relation']|undefined){
 const directions=Number(a!==null)+Number(b!==null);
 return {value:directions?((a??0)+(relation==='vs'?-(b??0):(b??0)))/2:null,
  forward:a,reverse:b,directions};
}

export function consolidatedInteraction(forward:Pair|undefined,reverse:Pair|undefined,model:ShrinkageModel|undefined){
 return consolidateAdjustedDirections(adjustedDelta(forward,model),adjustedDelta(reverse,model),forward?.relation??reverse?.relation);
}
