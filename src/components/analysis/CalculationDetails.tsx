import { MIN_APPEARANCES } from '../../analysis/enemies';
import { formatIndex } from '../../analysis/presentation';
import type { Answer } from '../../analysis/workspace';
import type { AnalysisContext } from '../../analysis/model';
import { ReportDialog } from './UI';

const percent = (value: number) =>
  value > 0 && value < 0.0005 ? '<0.1%' : value < 1 && value > 0.9995 ? '>99.9%' : (100 * value).toFixed(1) + '%';
const pairCount = (value: number) => (value > 0 && value < 0.0005 ? '<0.001' : value.toFixed(3));

export default function CalculationDetails({ answer, context }: { answer: Answer; context: AnalysisContext }) {
  const { result: stats, loading, timings, fixed } = answer;
  const joint = !!stats.allyTeams;
  const exact = stats.method === 'exact';
  const estimated = stats.meanMethod === 'monte-carlo';
  const contributions = stats.contributions;
  return (
    <ReportDialog label="Calculation details">
      <div className="analysis-diagnostics">
        <div className={exact ? 'method-line' : 'method-line estimated-distribution'}>
          {exact ? (
            <>
              <b>Exact</b>
              <span>
                {stats.N.toLocaleString('en-US')}{' '}
                {stats.N === 1 ? 'legal matchup' : joint ? 'legal matchups' : 'legal enemy compositions'}
              </span>
            </>
          ) : (
            <>
              <b>{estimated ? 'Estimated expected advantage' : 'Exact expected advantage'}</b>
              <span>Distribution estimated from {stats.N.toLocaleString('en-US')} simulated drafts</span>
            </>
          )}
        </div>
        <div className="breakdown">
          <dl>
            <div>
              <dt>Ally synergies</dt>
              <dd>{formatIndex(contributions.allies)}</dd>
            </div>
            <div>
              <dt>Matchups</dt>
              <dd>{formatIndex(contributions.matchups)}</dd>
            </div>
            <div>
              <dt>Enemy synergies (signed)</dt>
              <dd>{formatIndex(contributions.enemies)}</dd>
            </div>
            <div className="gold">
              <dt>{fixed ? 'Draft advantage' : 'Expected advantage'}</dt>
              <dd>{formatIndex(stats.mean)}</dd>
            </div>
          </dl>
          <dl>
            {!fixed && (
              <>
                <div>
                  <dt>Median</dt>
                  <dd>{formatIndex(stats.median)}</dd>
                </div>
                <div>
                  <dt>Q10 / Q90</dt>
                  <dd>
                    {formatIndex(stats.q10)} / {formatIndex(stats.q90)}
                  </dd>
                </div>
                <div>
                  <dt>Exactly neutral</dt>
                  <dd>{percent(stats.neutral)}</dd>
                </div>
              </>
            )}
            <div>
              <dt>Interaction coverage</dt>
              <dd>{percent(stats.coverage.overall.knownFraction)}</dd>
            </div>
          </dl>
        </div>
        <details>
          <summary>Method and thresholds</summary>
          <p>
            Seed {stats.seed}. Scores use 10 ally synergies, 25 matchups and 10 enemy synergies with the opposite
            sign. Each pair has weight 2/45.
          </p>
          {!fixed && (
            <p>
              Favorable drafts {percent(stats.favorable)} / Neutral {percent(stats.neutral)} / Unfavorable{' '}
              {percent(stats.unfavorable)}. Only a strictly positive Draft advantage counts as favorable. These shares do not predict win probability.
            </p>
          )}
          <p>
            Custom candidates start with equal weights. Solo Queue roles use game counts. Only legal matchups with
            ten distinct champions count.
          </p>
          {!fixed && (
            <p>
              Impact compares the conditional mean to the overall mean. Rankings exclude guaranteed and impossible
              picks.
            </p>
          )}
          {!exact && (
            <>
              <p>
                {estimated
                  ? 'Exact calculation unavailable. Pick rankings, tail presence and Lift require '
                  : 'Appearance, Average, Impact and ban gains are exact. Tail presence and Lift require '}
                {MIN_APPEARANCES} {stats.symmetric ? 'weighted draws' : 'draws'} per champion and role.
                {estimated &&
                  ' Bans require 100 enemy appearances, 100 remaining matchups and both gains above 2.5 paired standard errors.'}
              </p>
              {stats.symmetric && (
                <p>
                  Identical pools and weights. Each draw and its mirror share one weight. Worst matchups lists
                  only original draws.
                </p>
              )}
              {!!stats.directDraws && (
                <p>
                  {stats.directDraws.toLocaleString('en-US')} draws used direct weighted matching after low
                  acceptance.
                </p>
              )}
            </>
          )}
        </details>
        <details>
          <summary>Interaction coverage</summary>
          <div className="analysis-table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Interactions</th>
                  <th>0 directions</th>
                  <th>1 direction</th>
                  <th>2 directions</th>
                  <th>Known</th>
                </tr>
              </thead>
              <tbody>
                {(['allies', 'matchups', 'enemies', 'overall'] as const).map((k) => (
                  <tr key={k}>
                    <td>{k}</td>
                    <td>{pairCount(stats.coverage[k].missing)}</td>
                    <td>{pairCount(stats.coverage[k].one)}</td>
                    <td>{stats.coverage[k].two.toFixed(3)}</td>
                    <td>{percent(stats.coverage[k].knownFraction)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p>
            Unknown interactions contribute zero to Draft advantage. They remain distinct from observed neutral
            interactions.
          </p>
        </details>
        <details>
          <summary>Role populations</summary>
          <h3>
            {joint
              ? 'Role populations before enforcing champion uniqueness'
              : 'Population before and after exclusions'}
          </h3>
          <div className="analysis-table-wrap">
            <table>
              <thead>
                <tr>
                  {joint && <th>Team</th>}
                  <th>Role</th>
                  <th>Source</th>
                  <th>Observed picks</th>
                  <th>Eligible / supplied</th>
                  <th>Available</th>
                  <th>Games retained by threshold</th>
                </tr>
              </thead>
              <tbody>
                {[...(stats.allyPopulation ?? []), ...stats.population].map((p, i) => (
                  <tr key={i}>
                    {joint && <td>{i < 5 ? 'Ally' : 'Enemy'}</td>}
                    <td>{p.role === 'ADC' ? 'Bottom' : p.role}</td>
                    <td>
                      {p.source === 'pool'
                        ? 'Uniform pool'
                        : p.source === 'fixed'
                          ? 'Fixed champion'
                          : 'General population'}
                    </td>
                    <td>{p.observed}</td>
                    <td>{p.eligible}</td>
                    <td>{p.available}</td>
                    <td>{p.source ? '—' : percent(p.retainedFraction)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </details>
        <details>
          <summary>Data source and performance</summary>
          <dl className="analysis-performance">
            {Object.entries(timings).map(([name, value]) => (
              <div key={name}>
                <dt>{name.replace(/Ms$/, '')}</dt>
                <dd>{(value / 1000).toFixed(3)} s</dd>
              </div>
            ))}
          </dl>
          <p>
            Source {loading.source}. {loading.artifactRequests} compact-file requests,{' '}
            {(loading.artifactBytes / 1e6).toFixed(2)} MB compressed file/manifest,{' '}
            {(loading.artifactDecodedBytes / 1e6).toFixed(2)} MB decoded binary.
            {loading.artifactFallback && <> Fallback due to {loading.artifactFallback}.</>}
          </p>
          <p>
            {loading.memoryRows} fragments reused in this tab, {loading.diskRows} from browser cache and{' '}
            {loading.downloadedRows} downloaded ({(loading.downloadBytes / 1e6).toFixed(2)} MB decoded JSON).{' '}
            {loading.persistentCache
              ? 'Browser cache enabled.'
              : 'Persistent cache unavailable; this tab still reuses loaded data.'}
          </p>
          <p>
            {stats.method === 'exact'
              ? `${stats.attempts.toLocaleString('en-US')} Cartesian combinations examined`
              : `${stats.rejects.toLocaleString('en-US')} rejected draws`}{' '}
            with {stats.method === 'exact' ? 'legal probability mass' : 'acceptance'} {percent(stats.acceptance)}.
            Snapshot <code>{context.metadata.snapshotId}</code>
          </p>
          <p>
            Variance {stats.variance.toPrecision(8)}, shrinkage k = {context.model.k ?? 'zero-signal calibration'}
            .
          </p>
        </details>
      </div>
    </ReportDialog>
  );
}
