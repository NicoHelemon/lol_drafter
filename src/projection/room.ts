import type { projectedSwaps } from './swaps';
import type { BanEffect } from '../analysis/bans';
import { canBan } from '../domain/progression';
import { rolePoolEntries } from '../domain/rolePools';
import { type State } from '../domain/types';
import type { AnalysisContext } from '../analysis/model';
import type { ExceptionalFit } from '../domain/exceptionalPicks';

export interface Lineup {
  fixed: (string | null)[];
  pools: string[][];
  bans: string[];
}
export interface Job {
  banAction?: { replacing?: string };
  context: AnalysisContext;
  lineup: Lineup;
}
export type SuggestionReason = 'best' | 'balanced' | 'frequency';
export interface Estimate {
  offset: number;
  reason?: SuggestionReason;
  after: number | null;
  individual: number | null;
  impact: number | null;
  probability: number;
  fit?: ExceptionalFit;
}
export interface Slot {
  values: Record<string, Estimate>;
  reference: number | null;
  personal: boolean;
  hybrid: string[];
  frequent: string[];
}
export interface Projection {
  swaps?: ReturnType<typeof projectedSwaps>;
  suggestions: BanEffect[];
  mean: number;
  known: number;
  slots: Slot[];
  interactions: Float64Array;
  fixed: Lineup['fixed'];
}
export type Outcome = { projection: Projection; reason?: never } | { reason: string; projection?: never };
export interface Request {
  id: number;
  job: Job;
}
export type Reply = Outcome & { id: number };

export function roomLineup(s: State): Lineup {
  const rows = rolePoolEntries(s);
  return {
    fixed: rows.map(({ team, role }) => s.picks[team].find((p) => p.role === role)?.championId ?? null),
    pools: rows.map((p) => [...p.pool].sort()),
    bans: [...s.bans.ally, ...s.bans.enemy].filter((id): id is string => !!id).sort(),
  };
}

// Keep suggested choices and identifying information out of the payload.
export function roomJob(s: State, replacing?: string): Job | undefined {
  if (!s.dataset.snapshotId || !s.shrinkage || !s.roleCatalogue) return;
  const lineup = roomLineup(s);
  const canAdd = s.bans.ally.some((id, i) => !id && canBan(s, 'ally', i));
  if (replacing) lineup.bans = lineup.bans.filter((id) => id !== replacing);
  return {
    banAction: replacing || canAdd ? { replacing } : undefined,
    context: { metadata: { ...s.dataset, pairs: [] }, model: s.shrinkage, catalogue: s.roleCatalogue },
    lineup,
  };
}
export function revision(s: State, job: Job) {
  return JSON.stringify([
    job,
    s.side,
    s.openDraft,
    s.draftMode,
    s.draftStep,
    s.players.map((p) => [p.id, p.role]),
    Object.values(s.lineups ?? {}).map((team) => Object.entries(team).map(([role, p]) => [role, p?.id])),
  ]);
}

// Use the complete probability order, before reserving pool spots or sorting portraits.
export function suggestionLabel(slot: Slot, id: string, prioritize: boolean) {
  const reason = slot.values[id]?.reason;
  if (prioritize && reason === 'best') return 'Best pick';
  if (prioritize && reason === 'balanced') return 'Balanced pick';
  const rank = slot.frequent.indexOf(id) + 1;
  if (!rank) return;
  if (rank === 1) return 'Most likely pick';
  const lastTwo = rank % 100;
  const suffix = lastTwo >= 11 && lastTwo <= 13 ? 'th' : (['th', 'st', 'nd', 'rd'][rank % 10] ?? 'th');
  return rank + suffix + ' most likely pick';
}

// Capacity and preference are local display inputs, never worker hypotheses.
export function alternatives(
  slot: Slot,
  pool: string[],
  selected: string | undefined,
  used: Set<string>,
  capacity: number,
  prioritize: boolean,
) {
  const compare = byIndividual(slot);
  const unique = [...new Set(pool)];
  const own = unique.filter((id) => id !== selected && !used.has(id)).sort(compare);
  const blocked = unique.filter((id) => id !== selected && used.has(id));
  const missing = (prioritize ? slot.hybrid : slot.frequent).filter(
    (id) => id !== selected && !pool.includes(id) && !used.has(id),
  );
  const suggested = missing.slice(0, Math.max(0, capacity - own.length)).sort(compare);
  return { own, blocked, suggested };
}

function byIndividual(slot: Slot) {
  return (a: string, b: string) =>
    (slot.values[b]?.individual ?? -Infinity) - (slot.values[a]?.individual ?? -Infinity) ||
    Number(a) - Number(b);
}

// Reserve places first. Only the resulting display order crosses pool boundaries.
export function displayOrder(slot: Slot, choices: ReturnType<typeof alternatives>) {
  return [...choices.own, ...choices.suggested].sort(byIndividual(slot)).concat(choices.blocked);
}
