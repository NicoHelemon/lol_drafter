import type { State } from '../domain/types';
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

// Both the live bar and hypothetical picks always use the allied perspective.
export function draftAdvantage(value: number | null, side: State['side']) {
  if (value === null) return { label: 'N/A', color: 'neutral' };
  const label = scoreLabel(value);
  if (label === '+0.00') return { label: '0.00', color: 'neutral' };
  return {
    label: label.replace('-', '−'),
    color: value > 0 ? side : side === 'blue' ? 'red' : 'blue',
  };
}
