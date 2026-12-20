import { useEffect, useMemo, useState } from 'react';
import { MIN_APPEARANCES } from '../analysis/enemies';
import { selectAnalysisComposition } from '../analysis/configuration';
import { formatIndex as scoreLabel } from '../analysis/presentation';
import { hasAnalysisTeam } from '../analysis/teams';
import { useWorkspace, type Answer } from '../analysis/workspace';
import { readAnalysisContext } from '../analysis/data';
import { ANALYSIS_MIN_GAMES, type AnalysisContext } from '../analysis/model';
import { ROLES, type Team, type Role } from '../domain/types';
import { errorMessage } from '../lib/errors';
import { names } from '../components/Champions';
import GuideLink from '../components/GuideLink';
import AnalysisTeamEditor from '../components/AnalysisTeamEditor';
import CompositionRecommendations from '../components/CompositionRecommendations';
import { Insights, Extremes } from '../components/EnemyDiagnostics';
import AnalysisHistogram from '../components/AnalysisHistogram';
import { Summary, capture, Fixed, type Reference } from '../components/analysis/Summary';
import { Dialog, Face, Icon } from '../components/analysis/UI';
import Catalogue from '../components/analysis/Catalogue';
import '../scouting.css';
import './analysis.css';

const percent = (v: number) => (v * 100).toFixed(1) + '%';
export default function AnalysisPage() {
  const [context, setContext] = useState<AnalysisContext>(),
    [dataError, setDataError] = useState(''),
    [refresh, setRefresh] = useState(0);
  const [modal, show] = useState<'bans' | 'settings'>(),
    [reference, setRef] = useState<Reference>();
  const pinnedSnapshot = useMemo(() => new URLSearchParams(location.search).get('snapshot') ?? undefined, []);
  const w = useWorkspace(context);
  const { frame, edit, job, progress, space, answer, ranking, validation } = w;
  const { bans, seed, detail, view } = frame;
  const [draftSeed, enter] = useState(seed);
  const [away, setAway] = useState(false);
  useEffect(() => {
    document.title = 'Analyze composition | Draftroom';
    const check = () => setAway(scrollY > 220);
    window.addEventListener('scroll', check);
    return () => window.removeEventListener('scroll', check);
  }, []);
  useEffect(() => {
    const abort = new AbortController();
    void readAnalysisContext(pinnedSnapshot, abort.signal)
      .then((value) => {
        if (!abort.signal.aborted) setContext(value);
      })
      .catch((e) => {
        if (!abort.signal.aborted) setDataError(errorMessage(e));
      });
    return () => abort.abort();
  }, [refresh, pinnedSnapshot]);
  function reload() {
    w.resetResults();
    setRef(undefined);
    setContext(undefined);
    setDataError('');
    setRefresh((n) => n + 1);
  }
  const fixed = new Set(
    ROLES.flatMap((r) => [frame.ally.seats[r].fixed, frame.enemy.seats[r].fixed]).filter((v): v is string => !!v),
  );
  const blocked = new Set([...fixed, ...bans]);
  const shown = answer ?? (job?.kind === 'analysis' && !job.scroll ? w.previous : undefined);
  const stale = !!shown && !answer;
  const searching = view === 'search';
  const searchReason = !context ? 'Load the statistical dataset first.' : w.reason;
  const count = validation
    ? 'Check setup'
    : space.kind === 'multiple'
      ? (space.exactCount === undefined ? '≤ ' : '') +
        (space.exactCount ?? space.upperBound).toLocaleString('en-US') +
        ' allied lineups'
      : space.kind === 'unique'
        ? '1 allied lineup'
        : 'Solo Queue roles';
  function choose(side: Team, role: Role, id: string) {
    const team = structuredClone(frame[side]);
    team.seats[role].fixed = id;
    edit({ [side]: team, detail: side === 'enemy' ? detail : undefined, auto: true, view: 'analysis' });
  }
  function selectRow(picks: Answer['picks']) {
    edit({ ally: selectAnalysisComposition(frame.ally, picks), auto: true, view: 'analysis' }, 0);
  }
  const close = () => show(undefined);
  const validSeed =
    draftSeed.trim() !== '' &&
    Number.isInteger(Number(draftSeed)) &&
    Number(draftSeed) >= 0 &&
    Number(draftSeed) <= 0xffffffff;
  return (
    <div className="uxa analysis-page">
      <header>
        <div className="wrap">
          <a className="brand" href="/" aria-label="Draftroom">
            <svg width="25" height="27" viewBox="0 0 24 24">
              <path
                d="M12 1L23 12L12 23L1 12Z M12 6L18 12L12 18L6 12Z"
                fill="none"
                stroke="#f2ce87"
                strokeWidth="1.6"
              />
              <path d="M12 7L17 12L12 17Z" fill="#f2ce87" />
            </svg>
            <span>
              DRAFT<em>ROOM</em>
            </span>
          </a>
          <h1>Analyze composition</h1>
          <div className="analysis-data">
            {context ? (
              <>
                <small>
                  {context.metadata.tier} {context.metadata.context?.region} /{' '}
                  {context.catalogue.context.windowDays} days /{' '}
                  {new Date(context.metadata.importedAt).toLocaleDateString('en-GB', {
                    timeZone: 'Europe/Zurich',
                  })}
                </small>
                <button
                  className="ib"
                  title={pinnedSnapshot ? 'Reload snapshot' : 'Refresh data'}
                  aria-label={pinnedSnapshot ? 'Reload snapshot' : 'Refresh data'}
                  onClick={reload}
                >
                  <Icon name="reset" size={14} />
                </button>
              </>
            ) : (
              !dataError && <small role="status">Loading dataset…</small>
            )}
          </div>
          <GuideLink />
          <a className="home" href="/">
            <Icon name="back" size={14} /> Home
          </a>
        </div>
      </header>
      <div className="toolbar">
        <div className="wrap">
          <div className="analysis-history">
            <button className="ib" aria-label="Undo" disabled={!w.canUndo} title="Undo (Ctrl Z)" onClick={w.undo}>
              <Icon name="undo" />
            </button>
            <button
              className="ib"
              aria-label="Redo"
              title="Redo (Ctrl Shift Z)"
              disabled={!w.canRedo}
              onClick={w.redo}
            >
              <Icon name="redo" />
            </button>
            <button
              className="plain"
              aria-label="Reset all"
              title="Reset all"
              disabled={
                !hasAnalysisTeam(frame.ally) &&
                !hasAnalysisTeam(frame.enemy) &&
                !bans.length &&
                !frame.auto &&
                !searching &&
                !answer
              }
              onClick={w.reset}
            >
              <Icon name="reset" />
              <span>Reset</span>
            </button>
          </div>
          <div className="analysis-bans" role="group" aria-label="Shared bans">
            <Icon name="ban" />
            <span className="label">Bans</span>
            <small>{bans.length}/10</small>
            <div className="banlist">
              {bans.map((id) => (
                <button
                  className="banned"
                  key={id}
                  aria-label={'Unban ' + names[id]}
                  title={'Unban ' + names[id]}
                  onClick={() => edit({ bans: bans.filter((b) => b !== id), detail })}
                >
                  <Face id={id} />
                </button>
              ))}
              {bans.length < 10 && (
                <button
                  aria-label="Add analysis ban"
                  title="Add bans"
                  className="ib addban"
                  onClick={() => show('bans')}
                >
                  <Icon name="plus" />
                </button>
              )}
            </div>
          </div>
          <div className="calls">
            <small
              className="availability"
              title={w.reason || 'Legal allied lineups or upper bound before uniqueness constraints'}
            >
              {count}
            </small>
            <button
              aria-label="Simulation settings"
              title="Simulation settings"
              className="ib"
              onClick={() => {
                enter(seed);
                show('settings');
              }}
            >
              <Icon name="sliders" />
            </button>
            <button
              className={'run ' + (!searching ? 'primary' : 'secondary')}
              disabled={!context || !!validation || job?.kind === 'analysis'}
              aria-pressed={!searching && frame.auto && !detail}
              onClick={() => w.open('analysis')}
            >
              <Icon name="analyze" />
              {w.global ? 'Analysis' : 'Analyze'}
            </button>
            <button
              className={'find ' + (searching ? 'primary' : 'secondary')}
              disabled={job?.kind === 'search'}
              aria-disabled={!!searchReason}
              aria-pressed={searching}
              aria-describedby={searchReason ? 'reason' : undefined}
              title={searchReason || 'Compare allied compositions'}
              onClick={() => w.open('search')}
            >
              <Icon name="best" />
              {ranking ? 'Best compositions' : 'Find best compositions'}
            </button>
            {searchReason && <span id="reason">{searchReason}</span>}
          </div>
        </div>
      </div>
      <main className="wrap">
        {dataError && (
          <div className="alert" role="alert">
            Could not load the statistical dataset. {dataError}
            <button onClick={reload}>Retry</button>
          </div>
        )}
        <AnalysisTeamEditor
          teams={frame}
          catalogue={context?.catalogue}
          blocked={blocked}
          change={(side, team, replace) => {
            if (replace) w.resetResults();
            edit({ [side]: team, ...(replace ? { auto: false, view: 'analysis' as const } : {}) });
          }}
        />
        {validation && (
          <div className="alert" role={space.kind === 'incompatible' ? 'alert' : 'status'}>
            {validation}
          </div>
        )}
        <div className="output" ref={w.output}>
          {job && (
            <div className="loading" role="status">
              <button className="small" onClick={w.cancel}>
                Cancel
              </button>
              {progress && (
                <div className="analysis-progress">
                  <progress max={progress.total} value={progress.done} />
                  <span role="status">
                    {progress.phase === 'loading'
                      ? 'Loading analysis data…'
                      : progress.phase === 'preparing'
                        ? 'Preparing scores…'
                        : !['simulating'].includes(progress.phase)
                          ? `${({ generating: 'Generating compositions', exploring: 'Exploring candidates', refining: 'Refining shortlist', finalizing: 'Evaluating finalists' } as Record<string, string>)[progress.phase]} ${progress.done.toLocaleString('en-US')} of ${progress.total.toLocaleString('en-US')}`
                          : `Evaluating ${progress.done.toLocaleString('en-US')} of ${progress.total.toLocaleString('en-US')}`}
                  </span>
                </div>
              )}
            </div>
          )}
          {w.error && (
            <p className="alert" role="alert">
              {w.error}
            </p>
          )}
          {searching && !ranking && job?.kind !== 'search' && (
            <div className="warn">
              Recommendations expired or unavailable. {searchReason || 'Run a new search to refresh the ranking.'}
            </div>
          )}
          {ranking && (
            <div hidden={!searching}>
              <CompositionRecommendations
                key={ranking.id}
                result={ranking.result}
                working={!!job}
                lastPick={space.kind === 'multiple' && space.variableRoles === 1}
                onViewDetails={(row) => w.open('analysis', { id: row.id, picks: row.picks })}
                onSelectComposition={(row) => selectRow(row.picks)}
              />
            </div>
          )}
          {detail && !searching && (
            <div className="inspect">
              {ranking ? (
                <button className="plain" onClick={() => w.open('search')}>
                  ← Back to recommendations
                </button>
              ) : (
                <small>Previous recommendations have expired.</small>
              )}
              <div className="pics">
                {detail.picks.map((p) => (
                  <span title={names[p.championId]} key={p.role}>
                    <Face id={p.championId} />
                  </span>
                ))}
              </div>
              <small>
                Inspecting these allies. Your selections are unchanged. Estimates may differ from the ranking.
              </small>
              <button className="small gold" onClick={() => selectRow(detail.picks)}>
                Select composition
              </button>
            </div>
          )}
          {stale && !searching && <div className="warn">Previous result shown while updating.</div>}
          {shown && context && (
            <section
              className={'analysis-results ' + (stale ? 'stale' : '')}
              hidden={searching}
              inert={stale}
              aria-label={shown.result.allyTeams ? 'Pool analysis results' : 'Composition analysis results'}
            >
              <Summary
                now={capture(frame, shown, context.metadata.snapshotId!)}
                reference={reference}
                answer={shown}
                set={setRef}
                restore={() => reference && edit(reference.frame, 0)}
              />
              {shown.fixed ? (
                <Fixed answer={shown} />
              ) : (
                <>
                  <div className="results">
                    <AnalysisHistogram result={shown.result} />
                    <Insights
                      data={shown.enemies}
                      result={shown.result}
                      onSelect={choose}
                      working={!!job}
                      full={bans.length >= 10}
                      onBan={(id) => {
                        if (answer && !blocked.has(id) && bans.length < 10)
                          edit({ bans: [...bans, id], detail, auto: true }, 0);
                      }}
                    />
                  </div>
                  <Extremes data={shown.enemies} result={shown.result} />
                </>
              )}
              <Diagnostics result={shown} context={context} />
            </section>
          )}
          {reference && (!shown || searching) && (
            <div className="compare">
              <b>Reference saved</b>
              <button className="small" onClick={() => edit(reference.frame, 0)}>
                Restore reference
              </button>
              <button className="plain" onClick={() => setRef(undefined)}>
                Clear reference
              </button>
            </div>
          )}
          {context && !job && !shown && !searching && !validation && !w.error && (
            <p className="intro">
              Use + to add candidates or click a role name to import a player. Click a portrait to select or
              release it.
              <br />
              You can also analyze right away. Empty roles use Solo Queue pick rates.
            </p>
          )}
        </div>
      </main>
      {away && (
        <button className="to-board" onClick={() => window.scrollTo(0, 0)}>
          ↑ Configuration
        </button>
      )}
      {modal === 'bans' && (
        <Catalogue
          initial={bans}
          catalogue={context?.catalogue}
          blocked={fixed}
          close={close}
          apply={(ids) => {
            if (ids.join() !== bans.join())
              edit({
                bans: ids,
                detail: detail?.picks.some((p) => ids.includes(p.championId)) ? undefined : detail,
              });
          }}
        />
      )}
      {modal === 'settings' && (
        <Dialog title="Simulation settings" label="Simulation settings" close={close}>
          <label>
            Seed
            <input
              aria-label="Simulation seed"
              aria-invalid={!validSeed}
              type="number"
              min="0"
              max="4294967295"
              step="1"
              value={draftSeed}
              onChange={(e) => enter(e.target.value)}
            />
          </label>
          {!validSeed && (
            <p className="neg" role="alert">
              Use a whole seed between 0 and 4294967295.
            </p>
          )}
          <p>
            General-population picks need at least {ANALYSIS_MIN_GAMES.toLocaleString('en-US')} games on their
            role. Their game counts determine sampling weights; there is no additional role-share or pickrate
            filter. Custom candidates start with equal chances. Actual pick frequencies may vary depending on
            champion availability. Fixed champions are singleton pools. Bans apply to both teams. All ten
            champions must be different. Small spaces are enumerated exactly; larger spaces use 100,000 accepted
            simulations.
          </p>
          {context && (
            <p>
              {context.metadata.tier} {context.metadata.context?.region} / {context.catalogue.context.windowDays}{' '}
              days
              <br />
              Data collected{' '}
              {new Date(context.metadata.importedAt).toLocaleString('en-GB', { timeZone: 'Europe/Zurich' })}{' '}
              (Zurich time)
              <br />
              Snapshot <code>{context.metadata.snapshotId}</code>
            </p>
          )}
          <div className="modalfoot">
            <button className="plain" onClick={close}>
              Cancel
            </button>
            <button
              className="primary"
              disabled={!validSeed}
              onClick={() => {
                if (seed !== draftSeed) edit({ seed: draftSeed, detail });
                close();
              }}
            >
              Apply
            </button>
          </div>
        </Dialog>
      )}
    </div>
  );
}
function Diagnostics({ result, context }: { result: Answer; context: AnalysisContext }) {
  const joint = !!result.result.allyTeams;
  return (
    <details className="analysis-diagnostics">
      <summary>Calculation details</summary>
      <p>
        {result.result.method === 'exact' ? 'Exact distribution over' : 'Monte Carlo simulation with'}{' '}
        {result.result.N.toLocaleString('en-US')}{' '}
        {result.result.method === 'exact' ? (joint ? 'legal matchups' : 'legal enemy compositions') : 'scenarios'}{' '}
        (seed {result.result.seed}).
      </p>
      <p>
        Pick impact compares the mean with a champion in a given role to the overall mean. Picks can affect which
        other champions are available. Guaranteed picks have zero impact and are excluded, as are impossible
        picks.
      </p>
      {result.result.method === 'monte-carlo' && (
        <p>
          Pick rankings require at least {MIN_APPEARANCES} {result.result.symmetric ? 'weighted draws' : 'draws'}{' '}
          per champion and role. Ban suggestions require 100 enemy appearances and 100 remaining matchups. Both
          the enemy-only and combined gains must exceed 2.5 paired standard errors.
        </p>
      )}
      {result.result.symmetric && (
        <p>
          Both teams have identical options and weights. Each matchup and its mirror share one weight. Pick counts
          and thresholds use half the appearances across both sides. The Worst matchups list shows only original
          matchups.
        </p>
      )}
      {joint && (
        <p>
          Custom pools start with equal chances. Solo Queue picks are weighted by games on their role. All ten
          picks are conditioned jointly on bans and champion uniqueness. Each legal matchup retains its product
          weight before global normalization.{' '}
          {result.result.method === 'monte-carlo' && (
            <>
              Accepted {percent(result.result.acceptance)} of proposals.{' '}
              {result.result.directDraws
                ? result.result.directDraws.toLocaleString('en-US') +
                  ' draws used direct weighted matching after low acceptance.'
                : ''}
            </>
          )}
        </p>
      )}
      <div className="analysis-facts">
        <span>Q10 {scoreLabel(result.result.q10)}</span>
        <span>Median {scoreLabel(result.result.median)}</span>
        <span>Q90 {scoreLabel(result.result.q90)}</span>
      </div>
      <div className="analysis-facts">
        <span>Favorable {percent(result.result.favorable)}</span>
        <span>Exactly zero {percent(result.result.neutral)}</span>
        <span>Unfavorable {percent(result.result.unfavorable)}</span>
      </div>
      <h3>Contributions to the mean</h3>
      <div className="analysis-table-wrap">
        <table>
          <thead>
            <tr>
              <th>Contribution</th>
              <th>Draft-index points</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>10 ally synergies ({joint ? 'mean' : 'constant'})</td>
              <td>{scoreLabel(result.result.contributions.allies)}</td>
            </tr>
            <tr>
              <td>25 matchups (mean)</td>
              <td>{scoreLabel(result.result.contributions.matchups)}</td>
            </tr>
            <tr>
              <td>10 enemy synergies (signed mean)</td>
              <td>{scoreLabel(result.result.contributions.enemies)}</td>
            </tr>
            <tr>
              <td>Sum</td>
              <td>{scoreLabel(result.result.contributions.sum)}</td>
            </tr>
          </tbody>
        </table>
      </div>
      <h3>Average pair coverage per scenario</h3>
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
                <td>{result.result.coverage[k].missing.toFixed(3)}</td>
                <td>{result.result.coverage[k].one.toFixed(3)}</td>
                <td>{result.result.coverage[k].two.toFixed(3)}</td>
                <td>{percent(result.result.coverage[k].knownFraction)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p>
        Unknown interactions contribute zero to the index. They remain distinct from observed neutral
        interactions.
      </p>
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
            {[...(result.result.allyPopulation ?? []), ...result.result.population].map((p, i) => (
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
      <h3>Performance and provenance</h3>
      <dl className="analysis-performance">
        {Object.entries(result.timings).map(([name, value]) => (
          <div key={name}>
            <dt>{name}</dt>
            <dd>{(value / 1000).toFixed(3)} s</dd>
          </div>
        ))}
      </dl>
      <p>
        Data path: {result.loading.source}. {result.loading.artifactRequests} compact-file requests,{' '}
        {(result.loading.artifactBytes / 1e6).toFixed(2)} MB compressed file/manifest,{' '}
        {(result.loading.artifactDecodedBytes / 1e6).toFixed(2)} MB decoded binary.
        {result.loading.artifactFallback && <> Fallback: {result.loading.artifactFallback}.</>}
      </p>
      <p>
        {result.loading.memoryRows} fragments reused in this tab, {result.loading.diskRows} from browser cache and{' '}
        {result.loading.downloadedRows} downloaded ({(result.loading.downloadBytes / 1e6).toFixed(2)} MB decoded
        JSON).{' '}
        {result.loading.persistentCache
          ? 'Browser cache enabled.'
          : 'Persistent cache unavailable; this tab still reuses loaded data.'}
      </p>
      <p>
        {result.result.method === 'exact'
          ? `${result.result.attempts.toLocaleString('en-US')} Cartesian combinations examined`
          : `${result.result.rejects.toLocaleString('en-US')} rejected draws`}{' '}
        with {result.result.method === 'exact' ? 'legal probability mass' : 'acceptance'}{' '}
        {percent(result.result.acceptance)}. Snapshot <code>{context?.metadata.snapshotId}</code>
      </p>
      <p>
        Variance {result.result.variance.toPrecision(8)}, shrinkage k ={' '}
        {context?.model.k ?? 'zero-signal calibration'}. One snapshot supplies role counts, calibration and
        interactions. Scores are kept before display rounding.
      </p>
    </details>
  );
}
