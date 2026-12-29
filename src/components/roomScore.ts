import type { Swap } from '../domain/suggestedSwaps';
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

function signedSwapValue(value: number) {
  const magnitude = Math.abs(value).toFixed(3);
  if (magnitude === '0.000') return magnitude;
  return (value < 0 ? '−' : '+') + magnitude;
}

// The engine ranks by gain for the moving team. Both tabs display the allied change.
export function swapAdvantage({ before, after }: Pick<Swap, 'before' | 'after'>) {
  const delta = signedSwapValue(after - before);
  return {
    before: signedSwapValue(before),
    after: signedSwapValue(after),
    delta,
    short: 'Change in draft advantage ' + delta,
  };
}

// Preserve the rounded total. Of the two adjacent cent allocations, take
// the one with the smallest combined error. This never affects ranking.
export function contributionLabels(total: number, revealed: number, estimated: number) {
  const cents = Math.round(Number(scoreLabel(total)) * 100);
  const shown = Math.round((revealed * 100 + cents - estimated * 100) / 2);
  return [scoreLabel(shown / 100), scoreLabel((cents - shown) / 100)];
}

export function banValue(value: number, gain = false) {
  const label = signedSwapValue(value);
  return gain && value > 0 && label === '0.000' ? '< +0.001' : label;
}
