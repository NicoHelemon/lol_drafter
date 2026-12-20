import { useMemo, useState } from 'react';
import { roleName } from '../domain/roles';
import { ROLES } from '../domain/types';
import { Face, RolePic } from './analysis/UI';
import { names } from './Champions';
import { CoverageWarning, MetricHelp } from './AnalysisHelp';
import { formatIndex as scoreLabel } from '../analysis/presentation';
import {
  diverseRecommendations,
  type CompositionRecommendation,
  type Diversity,
  type SearchResult,
} from '../analysis/search';
const percent = (v: number) => `${(v * 100).toFixed(1)}%`;
type Sort = 'mean' | 'standardDeviation' | 'worst10Average' | 'favorable';
type Direction = 'ascending' | 'descending';
export default function CompositionRecommendations({
  result,
  working,
  lastPick,
  onViewDetails,
  onSelectComposition,
}: {
  result: SearchResult;
  lastPick: boolean;
  working: boolean;
  onViewDetails: (row: CompositionRecommendation) => void;
  onSelectComposition: (row: CompositionRecommendation) => void;
}) {
  const [diversity, setDiversity] = useState<Diversity>(lastPick ? 'overall' : 'balanced'),
    [limit, setLimit] = useState(5),
    [sort, setSort] = useState<{ key: Sort; direction: Direction }>({ key: 'mean', direction: 'descending' });
  const available = useMemo(
    () => diverseRecommendations(result.recommendations, diversity, 50),
    [result, diversity],
  );
  const rows = [...available.slice(0, limit)].sort(
    (a, b) =>
      (a[sort.key] - b[sort.key]) * (sort.direction === 'ascending' ? 1 : -1) ||
      available.indexOf(a) - available.indexOf(b),
  );
  function sortColumn(key: Sort, label: string) {
    const active = sort.key === key;
    return (
      <th scope="col" aria-sort={active ? sort.direction : 'none'}>
        <button
          type="button"
          className="th"
          aria-label={`Sort by ${label}`}
          onClick={() =>
            setSort((previous) => ({
              key,
              direction:
                previous.key === key
                  ? previous.direction === 'descending'
                    ? 'ascending'
                    : 'descending'
                  : key === 'standardDeviation'
                    ? 'ascending'
                    : 'descending',
            }))
          }
        >
          {label}
          {active && <span aria-hidden="true">{sort.direction === 'descending' ? ' ↓' : ' ↑'}</span>}
        </button>
      </th>
    );
  }
  return (
    <section
      className="card analysis-results composition-recommendations"
      aria-label="Best composition recommendations"
    >
      <div className="sectionhead">
        <h3>Best compositions</h3>
        <small>{rows.length} recommendations</small>
        <label>
          <span>
            Diversity{' '}
            <MetricHelp text="Diversity counts different champions, regardless of role. Balanced requires at least two different champions between each pair of recommendations; High requires three." />
          </span>
          <select
            aria-label="Recommendation diversity"
            value={diversity}
            onChange={(e) => {
              setDiversity(e.target.value as Diversity);
              setLimit(5);
            }}
          >
            <option value="overall">Best overall</option>
            <option value="balanced">Balanced</option>
            <option value="high">High</option>
          </select>
        </label>
      </div>
      <p className="analysis-interpretation">
        Rank follows mean advantage. Sorting only reorders the displayed recommendations. Gold outlines mark
        differences from rank 1.{!result.exact && ' Shortlisted results; global optimality is not guaranteed.'}
      </p>
      {available.length < 5 && (
        <p className="analysis-interpretation" role="status">
          Only {available.length} result{available.length === 1 ? '' : 's'} meet this diversity level among the
          evaluated finalists. Pools and selections may limit diversity.{' '}
          {available.length < result.recommendations.length && (
            <button className="small" onClick={() => setDiversity('overall')}>
              See best overall
            </button>
          )}
        </p>
      )}
      <div className="analysis-table-wrap">
        <table className="recommendation-table rankTable">
          <thead>
            <tr>
              <th scope="col" title="Mean-first rank after diversification">
                Rank
              </th>
              {ROLES.map((r) => (
                <th key={r} scope="col" aria-label={roleName(r)}>
                  <RolePic role={r} />
                  <span>{roleName(r)}</span>
                </th>
              ))}
              {sortColumn('mean', 'Expected advantage')}
              {sortColumn('worst10Average', 'Worst 10% average')}
              {sortColumn('favorable', 'Favorable drafts')}
              {sortColumn('standardDeviation', 'Std. deviation')}
              <th scope="col">Actions</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.id}>
                <td>
                  {available.indexOf(row) + 1}
                  <CoverageWarning coverage={row.coverage.overall} />
                </td>
                {row.picks.map((p, i) => (
                  <td
                    key={p.role}
                    className={'rankpick ' + (available[0].picks[i].championId !== p.championId ? 'diff' : '')}
                    title={roleName(p.role) + ' ' + names[p.championId]}
                  >
                    <Face id={p.championId} />
                    <small>{names[p.championId]}</small>
                  </td>
                ))}
                <td data-label="Expected">
                  <b>{scoreLabel(row.mean)}</b>
                </td>
                <td data-label="Worst 10%">{scoreLabel(row.worst10Average)}</td>
                <td data-label="Favorable">{percent(row.favorable)}</td>
                <td data-label="Std. dev.">{row.standardDeviation.toFixed(3)}</td>
                <td>
                  <div className="rowacts">
                    <button className="small" disabled={working} onClick={() => onViewDetails(row)}>
                      View details
                    </button>
                    <button
                      className="small secondary"
                      disabled={working}
                      onClick={() => onSelectComposition(row)}
                    >
                      Select composition
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {available.length > limit && (
        <button className="small-button" onClick={() => setLimit(limit === 5 ? 25 : 50)}>
          Show more
        </button>
      )}
      <details className="analysis-diagnostics">
        <summary>Calculation details</summary>
        <p>
          {result.exact
            ? 'Exact mean ranking.'
            : 'Progressive mean-first search; global optimality is not guaranteed.'}{' '}
          {result.explored.toLocaleString('en-US')} compositions explored,{' '}
          {result.feasible.toLocaleString('en-US')} feasible and {result.finalists} finalists evaluated.
        </p>
        <p>
          Using seed {result.seed} with {result.initialScenarios.toLocaleString('en-US')} initial scenarios and{' '}
          {result.conditionalFallbacks} conditional evaluations.
        </p>
        {result.warnings.map((w) => (
          <p key={w}>{w}</p>
        ))}
        <div className="analysis-table-wrap">
          <table aria-label="Recommendation calculation details">
            <thead>
              <tr>
                <th>Mean rank</th>
                <th>Evaluation</th>
                <th>Scenarios</th>
                <th>Mean SE</th>
                <th>Q10</th>
                <th>Median</th>
                <th>Q90</th>
                <th>Coverage</th>
                <th>Unknown / one / two directions</th>
                <th>Allies / matchups / enemies</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.id}>
                  <td>{available.indexOf(row) + 1}</td>
                  <td>{row.method === 'exact' ? 'Exact' : 'Monte Carlo'}</td>
                  <td>{row.N.toLocaleString('en-US')}</td>
                  <td>{row.method === 'exact' ? '—' : row.standardError.toFixed(4)}</td>
                  <td>{scoreLabel(row.q10)}</td>
                  <td>{scoreLabel(row.median)}</td>
                  <td>{scoreLabel(row.q90)}</td>
                  <td>{percent(row.coverage.overall.knownFraction)}</td>
                  <td>
                    {row.coverage.overall.missing.toFixed(3)} / {row.coverage.overall.one.toFixed(3)} /{' '}
                    {row.coverage.overall.two.toFixed(3)}
                  </td>
                  <td>
                    {scoreLabel(row.contributions.allies)} / {scoreLabel(row.contributions.matchups)} /{' '}
                    {scoreLabel(row.contributions.enemies)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p>
          Unknown interactions contribute zero to the index and remain distinct from known neutral interactions.
          Coverage counts pairs with at least one known direction. Favorable drafts are positive-index outcomes,
          not game win probabilities.
        </p>
        <ul>
          {result.stages.map((s, i) => (
            <li key={i}>
              {s.phase}: {s.candidates.toLocaleString('en-US')} candidates across{' '}
              {s.scenarios.toLocaleString('en-US')} scenarios in {(s.ms / 1000).toFixed(3)} s
            </li>
          ))}
        </ul>
        <p>
          Final Monte Carlo estimates use an independent random stream. Compatible scenario counts can differ by
          composition. View details re-evaluates one composition with the individual analysis engine; Monte Carlo
          estimates may differ slightly.
        </p>
      </details>
    </section>
  );
}
