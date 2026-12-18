import {scoreLabel as format} from '../domain/candidates';

// Keep the underlying precision for sorting, eligibility and team scoring.
export function scoreLabel(value:number|null){
 const label=format(value);
 return label==='-0.00'?'+0.00':label;
}
export function scoreTone(value:number|null){
 if(value===null)return 'muted';
 if(scoreLabel(value)==='+0.00')return 'neutral';
 return value<0?'negative':'positive';
}
