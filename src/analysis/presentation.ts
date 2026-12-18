import type {HistogramBin} from './simulation';
export const formatIndex=(value:number)=>`${value<0?'-':'+'}${Math.abs(value).toFixed(3)}`;
/** Symmetric bin boundaries; the entire observed histogram remains visible. */
export function histogramDomain(bins:HistogramBin[]){const extent=bins.reduce((n,b)=>Math.max(n,Math.abs(b.index),Math.abs(b.index+1)),1);return {lo:-extent,hi:extent};}

/** Keep legacy Worker validation wording consistent with the unified selection UI. */
export const selectionMessage=(message:string)=>message.replace(/Locked picks/g,'Selected champions').replace(/locked ally/g,'selected ally').replace(/unlocked allied/g,'unselected allied').replace(/Lock picks/g,'Select champions').replace(/a lock/g,'a selection').replace(/pools, locks/g,'pools, selections');
