import { useMemo, useState } from 'react';
import { roleName } from '../domain/roles';
import { ROLES } from '../domain/types';
import { Face, RolePic, ReportDialog } from './analysis/UI';
import { names } from './Champions';
import { CoverageWarning, MetricHelp } from './AnalysisHelp';
import { formatIndex as scoreLabel } from '../analysis/presentation';
import {
  compareRecommendations,
  diverseRecommendations,
  type CompositionRecommendation,
  type Diversity,
  type SearchResult,
} from '../analysis/search';
const definitions = {
  mean: 'Average allied draft advantage. Rank follows this value. Sorting only reorders the displayed recommendations.',
  worst10Average: 'Average advantage across the least favorable 10% of drafts.',
  favorable: 'Share of scenarios where Draft advantage is strictly positive. This is not a win probability.',
  standardDeviation: 'Spread of draft advantage across scenarios.',
};
const percent = (v: number) => `${(v * 100).toFixed(1)}%`;
type Sort = 'mean' | 'standardDeviation' | 'worst10Average' | 'favorable';
type Direction = 'ascending' | 'descending';
export default function CompositionRecommendations({
  result,
  onCancel,
  onViewDetails,
  onSelectComposition,
}: {
  result: SearchResult;
  onCancel: () => void;
  onViewDetails: (row: CompositionRecommendation) => void;
  onSelectComposition: (row: CompositionRecommendation) => void;
}) {
  const [diversity, setDiversity] = useState<Diversity>('overall'),
    [limit, setLimit] = useState(5),
    [sort, setSort] = useState<{ key: Sort; direction: Direction }>({ key: 'mean', direction: 'descending' });
  const available = useMemo(() => {
    if (!result.lists) return diverseRecommendations(result.recommendations, diversity, 50);
    const ready = new Map(result.recommendations.map((row) => [row.id, row]));
    const rows: CompositionRecommendation[] = [];
    for (const id of result.lists[diversity]) {
      const row = ready.get(id);
      if (!row) break;
      rows.push(row);
    }
    return rows;
  }, [result, diversity]);
  const total = result.lists?.[diversity].length ?? available.length;
  const waiting = available.length < Math.min(limit, total);
  function changeMode(mode: Diversity) {
    setDiversity(mode);
    setLimit(5);
  }
  // Never expose an incomplete prefix via overlap with a different mode.
  const readyLimit = waiting ? (limit === 50 ? 25 : 5) : limit;
  const rows = [...available.slice(0, readyLimit)].sort(
    (a, b) =>
      (a[sort.key] - b[sort.key]) * (sort.direction === 'ascending' ? 1 : -1) || compareRecommendations(a, b),
  );
  function sortColumn(key: Sort, label: string) {
    const active = sort.key === key;
    return (
      <th scope="col" aria-sort={active ? sort.direction : 'none'}>
        <MetricHelp
          text={definitions[key]}
          label={`Sort by ${label}`}
          onSort={() =>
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
        </MetricHelp>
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
        <small>
          {rows.length} recommendation{rows.length === 1 ? '' : 's'}
        </small>
        <div className="diversity">
          <MetricHelp text="Diversity counts different champions regardless of role. Balanced requires two differences between each pair of recommendations and High requires three.">
            Diversity
          </MetricHelp>
          <select
            aria-label="Recommendation diversity"
            value={diversity}
            onChange={(e) => changeMode(e.target.value as Diversity)}
          >
            <option value="overall">Best overall</option>
            <option value="balanced">Balanced</option>
            <option value="high">High</option>
          </select>
        </div>
      </div>
      {!result.exact && (
        <p className="analysis-interpretation">
          Shortlisted results. The search may miss a better composition.
        </p>
      )}
      {total < limit && (
        <p className="analysis-interpretation" role="status">
          {diversity === 'overall'
            ? `Only ${total} composition${total === 1 ? '' : 's'} available with these selections.`
            : `Only ${total} result${total === 1 ? '' : 's'} at this diversity level.`}{' '}
          {diversity !== 'overall' && total < result.feasible && (
            <button className="small" onClick={() => changeMode('overall')}>
              See best overall
            </button>
          )}
        </p>
      )}
      <div className="analysis-table-wrap">
        <table className="recommendation-table rankTable">
          <thead>
            <tr>
              <th scope="col">
                <MetricHelp text="Rank by expected advantage after applying diversity.">Rank</MetricHelp>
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
              <th scope="col" aria-label="Actions" />
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.id}>
                <td>
                  {available.indexOf(row) + 1}
                  <CoverageWarning coverage={row.coverage.overall} />
                </td>
                {row.picks.map((p) => (
                  <td
                    key={p.role}
                    className="rankpick"
                    data-hint={roleName(p.role) + ' ' + names[p.championId]}
                  >
                    <Face id={p.championId} />
                    <small>{names[p.championId]}</small>
                  </td>
                ))}
                <td data-label="Expected">
                  <b>{scoreLabel(row.mean)}</b>
                </td>
                <td data-label="Worst 10%">{scoreLabel(row.worst10Average)}</td>
                <td data-label="Favorable drafts">{percent(row.favorable)}</td>
                <td data-label="Std. dev.">{row.standardDeviation.toFixed(3)}</td>
                <td>
                  <div className="rowacts">
                    <button className="small" onClick={() => onViewDetails(row)}>
                      View details
                    </button>
                    <button className="small secondary" onClick={() => onSelectComposition(row)}>
                      Select composition
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="ranking-actions">
        {total > limit && !waiting && (
          <button className="plain show-ranking" onClick={() => setLimit(limit === 5 ? 25 : 50)}>
            Show more
          </button>
        )}
        {!result.complete && (
          <div className="ranking-pending">
            <small role="status">
              {waiting ? `Preparing ${Math.min(limit, total)} results…` : 'Preparing more results…'}
            </small>
            <button className="plain" onClick={onCancel}>
              Cancel
            </button>
          </div>
        )}
        <ReportDialog label="Calculation details">
          <div className="analysis-diagnostics">
            <div className="method-line">
              <b>{result.exact ? 'Exact mean ranking' : 'Shortlisted ranking'}</b>
              <span>
                {result.explored.toLocaleString('en-US')} compositions explored /{' '}
                {result.feasible.toLocaleString('en-US')} feasible / {result.finalists} distinct finalists
              </span>
            </div>
            {!result.exact && (
              <p>Shortlisting may miss the best composition even when the finalists are evaluated exactly.</p>
            )}
            {rows.some((row) => row.method === 'monte-carlo') && (
              <p>Simulated distributions use only compatible drafts. Each row shows its actual count.</p>
            )}
            <div className="analysis-table-wrap">
              <table aria-label="Finalist evaluations">
                <thead>
                  <tr>
                    <th>Rank</th>
                    <th>Distribution</th>
                    <th>Scenarios</th>
                    <th>Mean SE</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row) => (
                    <tr key={row.id}>
                      <td>{available.indexOf(row) + 1}</td>
                      <td>{row.method === 'exact' ? 'Enumerated' : 'Simulated'}</td>
                      <td>{row.N.toLocaleString('en-US')}</td>
                      <td>{result.exact || row.method === 'exact' ? '—' : row.standardError.toFixed(4)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <details>
              <summary>Search stages and precision</summary>
              <p>
                Seed {result.seed}. {result.conditionalFallbacks} conditional evaluations.
                {!!result.initialScenarios &&
                  ` The initial pass used ${result.initialScenarios.toLocaleString('en-US')} scenarios.`}
              </p>
              {result.warnings.map((w) => (
                <p key={w}>{w}</p>
              ))}
              <div className="analysis-table-wrap">
                <table aria-label="Recommendation calculation details">
                  <thead>
                    <tr>
                      <th>Mean rank</th>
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
                Unknown interactions contribute zero to Draft advantage and remain distinct from known neutral
                interactions. Coverage counts pairs with at least one known direction. Favorable drafts measure
                the share of scenarios with strictly positive Draft advantage. This is not a win probability.
              </p>
              <ul>
                {result.stages.map((s, i) => (
                  <li key={i}>
                    {s.phase} / {s.candidates.toLocaleString('en-US')} candidates
                    {s.scenarios > 0 && ` across ${s.scenarios.toLocaleString('en-US')} scenarios`} in{' '}
                    {(s.ms / 1000).toFixed(3)} s
                  </li>
                ))}
              </ul>
              <p>
                Simulated distributions use shared draws where possible. Only compatible opponents count. View
                details evaluates the selected lineup separately. Simulated statistics can differ.
              </p>
            </details>
          </div>
        </ReportDialog>
      </div>
    </section>
  );
}
