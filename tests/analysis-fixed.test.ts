import { it, expect } from 'vitest';
import { ROLES } from '../src/domain/types';
import { champions, initialState } from '../src/data/provider';
import { AnalysisCorpus, prepareAnalysis } from '../src/analysis/model';
import { ExactAnalysis } from '../src/analysis/exact';
import { fixedMatchup } from '../src/analysis/fixed';
import { analysisFixture } from './fixtures/analysis-state';
import { score } from '../src/domain/scoring';
import { teamAdvantage } from '../src/domain/teamScore';
import { signed, tone } from '../src/analysis/presentation';
import { configurationSpace, enemyPopulation } from '../src/analysis/configuration';
import { searchInput } from '../src/analysis/search';
import { emptyAnalysisTeam } from '../src/analysis/teams';

it('exact singleton matches both Room perspectives and each interaction contributes once', () => {
  const data = analysisFixture(),
    corpus = new AnalysisCorpus(
      champions.map((c) => c.id),
      data,
    );
  for (const key of data.keys) corpus.apply(corpus.pack(key, data.raw(key)));
  const state = initialState('player', 'Guest');
  state.dataset.pairs = data.keys.flatMap(data.raw);
  state.shrinkage = data.model;
  const picks = ROLES.map((role, i) => ({ role, championId: data.allies[i].split(':')[0] }));
  const prepared = prepareAnalysis(corpus, { picks, bans: ['122'], seed: 1 });
  const exact = new ExactAnalysis(prepared, 1);
  while (!exact.done) exact.step();
  const result = exact.finish();
  const rows = fixedMatchup(corpus, result, picks)!;
  expect(rows).toHaveLength(10);
  expect(fixedMatchup(corpus, { ...result, method: 'monte-carlo' }, picks)).toBeUndefined();
  expect(fixedMatchup(corpus, { ...result, N: 2 }, picks)).toBeUndefined();
  state.picks.ally = picks;
  state.picks.enemy = ROLES.map((role, i) => ({ role, championId: rows[i + 5].id }));
  expect(teamAdvantage(state).value).toBeCloseTo(result.mean, 12);
  let sum = 0;
  rows.forEach((row, i) => {
    if (i === 5) state.picks = { ally: state.picks.enemy, enemy: state.picks.ally };
    expect(row.score).toBeCloseTo(score(row.id, ROLES[i % 5], state).value!, 12);
    row.pairs.forEach((pair, j) => {
      expect(pair?.contribution).toEqual(rows[j].pairs[i]?.contribution);
      if (j > i) sum += pair?.contribution ?? 0;
    });
  });
  expect(sum).toBeCloseTo(result.mean, 12);
});
it('finds the only variable role after uniqueness and exclusions, not just pool sizes', () => {
  const team = emptyAnalysisTeam(),
    ids = new Set(champions.map((c) => c.id));
  const { allies, catalogue } = analysisFixture();
  ROLES.forEach((role, i) => (team.seats[role].manualPool = [allies[i].split(':')[0]]));
  team.seats.Top.manualPool.push('43');
  team.seats.Jungle.manualPool.push('58', '43');
  team.seats.Mid.manualPool.push('89');
  const config = (bans: string[]) =>
    configurationSpace(searchInput(team, bans, enemyPopulation(emptyAnalysisTeam()), 3), catalogue, ids);
  expect(config([])).toMatchObject({ kind: 'multiple', variableRoles: 2 });
  expect(config(['43'])).toMatchObject({ kind: 'unique' });
  team.seats.Jungle.manualPool.push('13');
  expect(config(['43'])).toMatchObject({ kind: 'multiple', variableRoles: 1 });
});
it('never highlights a rounded zero as a negative or positive improvement', () => {
  expect(signed(-0.00049, 3)).toBe('+0.000');
  expect(tone(0.00049)).toBe('');
  expect(tone(-0.00049, 4)).toBe('neg');
  expect(signed(-0.00049, 4)).toBe('-0.0005');
});
