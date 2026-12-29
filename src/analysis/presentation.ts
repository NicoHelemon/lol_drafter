import type {HistogramBin,SimulationResult} from './simulation';
export function signed(value:number,digits:number){
 const magnitude=Math.abs(value).toFixed(digits)
 return (value<0&&Number(magnitude)!==0?'-':'+')+magnitude
}
export const formatIndex=(value:number)=>signed(value,3);
export const tone=(value:number,digits=3)=>Number(value.toFixed(digits))===0?'':value>0?'pos':'neg';
/** Symmetric bin boundaries; the entire observed histogram remains visible. */
export function histogramDomain(bins:HistogramBin[]){const extent=bins.reduce((n,b)=>Math.max(n,Math.abs(b.index),Math.abs(b.index+1)),1);return {lo:-extent,hi:extent};}

/** Keep legacy Worker validation wording consistent with the unified selection UI. */
export const selectionMessage=(message:string)=>message.replace(/Locked picks/g,'Selected champions').replace(/locked ally/g,'selected ally').replace(/unlocked allied/g,'unselected allied').replace(/Lock picks/g,'Select champions').replace(/a lock/g,'a selection').replace(/pools, locks/g,'pools, selections');

/** Keep the balanced prefix, then relax the distance for distinct alternatives. */
export function worstExamples({balanced,overall}:{balanced:number[];overall:number[]},
 result:Pick<SimulationResult,'teams'|'allyTeams'>){
 if(balanced.length===overall.length)return balanced;
 // The Worker already removes identical lineups. Prefer a change of at
 // least one champion before admitting different assignments of the same set.
 const members=(ids:Uint16Array,i:number)=>ids.slice(5*i,5*i+5).sort().join(',');
 const key=(i:number)=>members(result.teams,i)+'|'+(result.allyTeams?members(result.allyTeams,i):'');
 const selected=new Set(balanced),seen=new Set(balanced.map(key));
 for(const i of overall){
  const signature=key(i);
  if(!seen.has(signature)){selected.add(i);seen.add(signature);}
 }
 return [...new Set([...selected,...overall])].slice(0,overall.length);
}

/** Four equal intervals, rounded to readable percentage steps. */
export function histogramScale(peak:number){
 const target=Math.max(.00001,peak)*1.15;
 const decimals=Math.max(0,1+Math.ceil(-Math.log10(target/4)));
 const unit=10**-decimals;
 const top=Math.min(1,4*Math.round(target/(4*unit))*unit);
 return {top,precision:Math.max(0,decimals-2)};
}

export const formatGain = (value: number) =>
  value > 0 && signed(value, 4) === '+0.0000' ? '< +0.0001' : signed(value, 4);
