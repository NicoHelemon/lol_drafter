import { useEffect, useId, useState } from 'react';
import type { AnalysisResult } from '../analysis/expectation';
import { MIN_APPEARANCES, WORST_LIMIT, type EnemyDiagnostics, type Threat } from '../analysis/enemies';
import { signed, tone, formatGain, formatIndex, worstExamples } from '../analysis/presentation';
import { ROLES, type Team, type Role } from '../domain/types';
import { roleName } from '../domain/roles';
import { RolePic, Face, ReportDialog } from './analysis/UI';
import { MetricHelp } from './AnalysisHelp';
import { names } from './Champions';

type Metric = 'appearance' | 'presence' | 'impact' | 'mean';
function metrics(allied: boolean): [Metric, string, string][] {
  const tail = allied ? 'Best' : 'Worst';
  return [
    ['mean', 'Average', 'Mean allied advantage when this champion is picked in this role.'],
    [
      'impact',
      'Impact',
      (allied
        ? 'Average change in draft advantage when this champion is on your team. Positive values indicate more favorable drafts.'
        : 'Average change in draft advantage when this champion is on the enemy team. Negative values indicate more difficult drafts.') +
        ' This is the conditional mean minus the overall mean. Association does not imply causation.',
    ],
    [
      'appearance',
      'Appearance',
      allied
        ? 'Chance of picking this champion in this role after bans, selections and champion uniqueness.'
        : 'Chance of facing this champion in this role after picks, bans and champion uniqueness.',
    ],
    [
      'presence',
      tail + ' 10% presence',
      'Share of the ' +
        tail.toLowerCase() +
        ' 10% of outcomes containing this pick. Tied scores share the remaining probability proportionally. Lift divides this share by overall appearance in the same distribution. For simulated tails both frequencies use the sample.',
    ],
  ];
}
const percent = (x: number) =>
  x > 0 && x < 0.0005 ? '<0.1%' : x < 1 && x > 0.9995 ? '>99.9%' : (100 * x).toFixed(1) + '%';
const score = (x: number) => formatIndex(Math.abs(x) < 0.0005 ? 0 : x);

function useTableState(ascending: boolean, initialRole = 'all') {
  const [filter, setRole] = useState<string>();
  const role = filter ?? initialRole;
  const [limit, setLimit] = useState(5);
  const [sort, setSort] = useState<{ key: Metric; ascending: boolean }>({ key: 'impact', ascending });
  return { role, setRole, limit, setLimit, sort, setSort };
}

type Props = {
  data: EnemyDiagnostics;
  result: AnalysisResult;
  onBan: (id: string) => void;
  working: boolean;
  full: boolean;
  onSelect: (side: Team, role: Role, id: string) => void;
};
export function Insights({ data, result, onSelect, ...actions }: Props) {
  const id = useId();
  const variable = data.alliedPicks?.some((t) => t.status !== 'fixed' && t.status !== 'impossible');
  const tabs = [...(variable ? ['Allied picks'] : []), 'Enemy threats', 'Suggested bans'];
  const [tab, setTab] = useState(tabs[0]);
  const allied = tab === 'Allied picks',
    bans = tab === 'Suggested bans';
  const [banLimit, setBanLimit] = useState(5);
  const [order, setOrder] = useState<BanOrder>({ key: 'score', ascending: false });
  useEffect(() => {
    if (!variable && allied) setTab('Enemy threats');
  }, [variable, allied]);
  // Include feasible unseen and rare alternatives when identifying variable roles.
  const partial = result.allyPopulation?.some((p) => !p.source);
  const custom = partial
    ? result
        .allyPopulation!.filter(
          (p) =>
            p.source === 'pool' &&
            data.alliedPicks?.some((t) => t.role === p.role && t.status !== 'fixed' && t.status !== 'impossible'),
        )
        .map((p) => p.role)
    : [];
  const initial = custom.length > 1 ? 'custom' : (custom[0] ?? 'all');
  const allyState = useTableState(false, initial),
    enemyState = useTableState(true);
  const { role, setRole, limit, setLimit, sort, setSort } = allied ? allyState : enemyState;
  const threats = allied ? (data.alliedPicks ?? []) : data.threats;
  useEffect(() => {
    if (allyState.role === 'custom' && custom.length < 2) allyState.setRole(initial);
  }, [initial, allyState.role]);
  const title = 'Champion insights';
  const filtered = threats.filter(
    (t) => role === 'all' || t.role === role || (role === 'custom' && custom.includes(t.role)),
  );
  const rows = filtered
    .filter((t) => t.status === 'ranked')
    .sort(
      (a, b) =>
        Number(a[sort.key] === null) - Number(b[sort.key] === null) ||
        (a[sort.key]! - b[sort.key]!) * (sort.ascending ? 1 : -1) ||
        ROLES.indexOf(a.role) - ROLES.indexOf(b.role) ||
        Number(a.championId) - Number(b.championId),
    );
  const count = (status: Threat['status']) => filtered.filter((t) => t.status === status).length;
  const sampled = result.method === 'monte-carlo';
  const omissions = [
    count('fixed') && count('fixed') + ' guaranteed',
    count('impossible') && count('impossible') + ' impossible',
    count('rare') && count('rare') + ' below ' + MIN_APPEARANCES + ' draws',
    count('unseen') && count('unseen') + ' possible but unseen',
  ]
    .filter(Boolean)
    .join(', ');
  const exclusionNote = omissions ? ' Omitted for this filter: ' + omissions + '.' : '';

  return (
    <section className="card insights enemy-panel" aria-label={title}>
      <div className="sectionhead">
        <div className="analysis-tabs insight-tabs" role="tablist" aria-label="Champion insights">
          {tabs.map((label, i) => (
            <button
              key={label}
              className={'tab ' + (tab === label ? 'active' : '')}
              role="tab"
              id={id + label.replace(' ', '-')}
              aria-controls={id}
              aria-selected={label === tab}
              tabIndex={label === tab ? 0 : -1}
              onClick={() => setTab(label)}
              onKeyDown={(e) => {
                if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
                  e.preventDefault();
                  const next = tabs[(i + (e.key === 'ArrowRight' ? 1 : -1) + tabs.length) % tabs.length];
                  setTab(next);
                  document.getElementById(id + next.replace(' ', '-'))?.focus();
                }
              }}
            >
              {label}
              {label === 'Suggested bans' && data.bans.suggestions.length > 0 && (
                <small aria-hidden="true">{data.bans.suggestions.length}</small>
              )}
            </button>
          ))}
        </div>{' '}
        {!bans && (
          <select
            aria-label={allied ? 'Filter allied picks by role' : 'Filter enemy picks by role'}
            value={role}
            onChange={(e) => {
              setRole(e.target.value);
              setLimit(5);
            }}
          >
            <option value="all">All roles</option>
            {allied && custom.length > 1 && <option value="custom">Custom pools</option>}
            {ROLES.map((r) => (
              <option key={r} value={r}>
                {roleName(r)}
              </option>
            ))}
          </select>
        )}
      </div>
      <div id={id} role="tabpanel" aria-labelledby={id + tab.replace(' ', '-')}>
        {bans ? (
          <BanTable
            {...actions}
            data={data.bans}
            sampled={result.meanMethod === 'monte-carlo'}
            order={order}
            setOrder={setOrder}
            limit={banLimit}
            more={() => setBanLimit(data.bans.suggestions.length)}
          />
        ) : (
          <>
            {rows.length > 0 && (
              <div className="analysis-table-wrap">
                <table className="insightTable enemy-threats">
                  <thead>
                    <tr>
                      <th scope="col">Champion</th>
                      {metrics(allied).map(([key, label, help]) => (
                        <th
                          key={key}
                          scope="col"
                          aria-sort={key !== sort.key ? 'none' : sort.ascending ? 'ascending' : 'descending'}
                        >
                          <MetricHelp
                            label={'Sort by ' + label}
                            text={help + (key === 'appearance' ? exclusionNote : '')}
                            onSort={() =>
                              setSort({
                                key,
                                ascending: key === sort.key ? !sort.ascending : key === 'impact' && !allied,
                              })
                            }
                          >
                            {key === 'presence' ? (allied ? 'Best 10%' : 'Worst 10%') : label}
                            {key === sort.key && (sort.ascending ? ' ↑' : ' ↓')}
                          </MetricHelp>
                        </th>
                      ))}
                      <th scope="col" aria-label="Action" />
                    </tr>
                  </thead>
                  <tbody>
                    {rows.slice(0, limit).map((t) => (
                      <tr key={t.role + t.championId}>
                        <td>
                          <div className="who">
                            <Face id={t.championId} />
                            <RolePic role={t.role} />
                            <b data-hint={roleName(t.role)}>
                              {names[t.championId]}
                              <span className="sr-only"> {roleName(t.role)}</span>
                            </b>
                          </div>
                        </td>
                        <td data-label="Average">{score(t.mean!)}</td>
                        <td data-label="Impact">
                          <strong className={tone(t.impact!)}>{score(t.impact!)}</strong>
                        </td>
                        <td data-label="Appearance">
                          {sampled ? (
                            <MetricHelp
                              text={
                                t.count.toLocaleString('en-US') +
                                (result.symmetric ? ' weighted draws' : ' draws') +
                                ' for ' +
                                names[t.championId] +
                                ' in ' +
                                roleName(t.role) +
                                '.'
                              }
                            >
                              {percent(t.appearance)}
                            </MetricHelp>
                          ) : (
                            percent(t.appearance)
                          )}
                        </td>
                        <td data-label={allied ? 'Best 10%' : 'Worst 10%'}>
                          {t.presence === null || t.lift === null ? (
                            <MetricHelp
                              label={'Tail statistics unavailable for ' + names[t.championId]}
                              text={`Presence and Lift require ${MIN_APPEARANCES} ${result.symmetric ? 'weighted draws' : 'draws'} in this role. Observed ${t.count.toLocaleString('en-US')}.`}
                            >
                              —
                            </MetricHelp>
                          ) : (
                            <MetricHelp text={'Lift ' + t.lift.toFixed(2) + (sampled
                              ? '×. Both frequencies use the same simulated drafts.'
                              : '× compared with overall appearance.')}>
                              {percent(t.presence)}
                            </MetricHelp>
                          )}
                        </td>
                        <td>
                          <button
                            className="small"
                            disabled={actions.working}
                            aria-label={'Select ' + names[t.championId] + ' ' + roleName(t.role)}
                            onClick={() => onSelect(allied ? 'ally' : 'enemy', t.role, t.championId)}
                          >
                            Select
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            {rows.length > limit && (
              <button className="more" onClick={() => setLimit(limit + 20)}>
                Show more
              </button>
            )}
            {!rows.length && (
              <p className="analysis-interpretation">
                No variable {allied ? 'allied' : 'enemy'} picks to rank for this filter.{exclusionNote}
              </p>
            )}
          </>
        )}
      </div>
    </section>
  );
}

export function Extremes({ data, result }: Pick<Props, 'data' | 'result'>) {
  const [limit, setLimit] = useState(5);
  const allies = result.allyTeams;
  const title = allies ? 'Worst matchups' : 'Worst enemy compositions';
  const rows = worstExamples(data.worst, result);
  return (
    <ReportDialog kind="worst" label={title}>
      <p className="analysis-interpretation">
        {result.method === 'exact'
          ? 'Lowest allied advantage across the complete legal population.'
          : `Lowest allied advantage observed in ${result.N.toLocaleString('en-US')} simulated draws. The sample may miss worse teams.`}{' '}
        Examples are diversified when possible. Duplicates are hidden.{' '}
        {rows.length === WORST_LIMIT && `Showing up to ${WORST_LIMIT} ${allies ? 'matchups' : 'teams'}.`}
      </p>
      {allies ? (
        <ol className="matchup-list">
          {rows.slice(0, limit).map((i, rank) => (
            <li key={i}>
              <span className="matchup-rank">#{rank + 1}</span>
              <div className="matchup-sides">
                {[allies, result.teams].map((team, side) => (
                  <div key={side} className="matchup-side">
                    <b>{side ? 'Enemy' : 'Ally'}</b>
                    <div className="recommendation-picks">
                      {ROLES.map((role, r) => {
                        const id = result.championIds[team[5 * i + r]];
                        return (
                          <span key={role} data-hint={`${names[id]} (${roleName(role)})`}>
                            <Face id={id} />
                            <small>{names[id]}</small>
                          </span>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
              <strong aria-label={'Allied advantage ' + score(result.scores[i])}>
                {score(result.scores[i])}
              </strong>
            </li>
          ))}
        </ol>
      ) : (
        <div className="analysis-table-wrap">
          <table className="recommendation-table enemy-worst">
            <thead>
              <tr>
                <th scope="col">Rank</th>
                <th scope="col">
                  <div className="recommendation-picks">
                    {ROLES.map((r) => (
                      <span key={r}>
                        <RolePic role={r} />
                        {roleName(r)}
                      </span>
                    ))}
                  </div>
                </th>
                <th scope="col">Allied advantage</th>
              </tr>
            </thead>
            <tbody>
              {rows.slice(0, limit).map((i, rank) => (
                <tr key={i}>
                  <td>{rank + 1}</td>
                  <td>
                    <div className="recommendation-picks">
                      {ROLES.map((role, r) => {
                        const id = result.championIds[result.teams[5 * i + r]];
                        return (
                          <span key={role} data-hint={`${names[id]} (${roleName(role)})`}>
                            <Face id={id} />
                            <small>{names[id]}</small>
                          </span>
                        );
                      })}
                    </div>
                  </td>
                  <td>{score(result.scores[i])}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {rows.length > limit && (
        <button className="more" onClick={() => setLimit(limit === 5 ? 25 : WORST_LIMIT)}>
          Show more
        </button>
      )}
    </ReportDialog>
  );
}

const banColumns = [
  [
    'score',
    'Ban score',
    'The smaller of the global gain and the enemy-only benefit. This accounts for the loss of allied options.',
  ],
  [
    'after',
    'After ban',
    'Expected allied advantage after this ban, using the global gain.',
  ],
  ['enemy', 'Enemy presence', 'Chance the enemy team picks the champion in any role.'],
  ['ally', 'Ally presence', 'Chance the allied team picks the champion in any role.'],
] as const;
type BanOrder = { key: (typeof banColumns)[number][0]; ascending: boolean };
function BanTable({
  data,
  sampled,
  order,
  setOrder,
  limit,
  more,
  full,
  working,
  onBan,
}: Pick<Props, 'full' | 'working' | 'onBan'> & {
  data: EnemyDiagnostics['bans'];
  sampled: boolean;
  order: BanOrder;
  setOrder: (order: BanOrder) => void;
  limit: number;
  more: () => void;
}) {
  if (full) return <p role="status">All ten bans are used. Remove a ban in Team configuration to make room.</p>;
  if (data.symmetric)
    return (
      <p role="status">
        Both teams have identical options and weights. A shared ban leaves mean advantage at zero.
      </p>
    );
  if (!data.suggestions.length)
    return (
      <p role="status">
        {sampled
          ? 'No clear positive ban in this sample. Small or uncertain gains are omitted.'
          : 'No legal ban improves mean advantage with a positive benefit from removing the enemy pick.'}
      </p>
    );
  const rows = [...data.suggestions].sort((a, b) => (a[order.key] - b[order.key]) * (order.ascending ? 1 : -1));
  return (
    <>
      <div className="analysis-table-wrap">
        <table className="insightTable suggested-bans">
          <thead>
            <tr>
              <th scope="col">Champion</th>
              {banColumns.map(([key, label, help]) => (
                <th
                  key={key}
                  scope="col"
                  aria-sort={order.key !== key ? 'none' : order.ascending ? 'ascending' : 'descending'}
                >
                  <MetricHelp
                    text={help}
                    label={'Sort by ' + label}
                    onSort={() => setOrder({ key, ascending: key === order.key && !order.ascending })}
                  >
                    {label}
                    {order.key === key && (order.ascending ? ' ↑' : ' ↓')}
                  </MetricHelp>
                </th>
              ))}
              <th scope="col" aria-label="Action" />
            </tr>
          </thead>
          <tbody>
            {rows.slice(0, limit).map((row) => (
              <tr key={row.championId}>
                <td>
                  <div className="who">
                    <Face id={row.championId} />
                    <b>{names[row.championId]}</b>
                  </div>
                </td>
                <td data-label="Ban score">
                  <MetricHelp
                    text={
                      names[row.championId] +
                      '. Global gain ' +
                      formatGain(row.globalGain) +
                      ', enemy-only gain ' +
                      formatGain(row.enemyGain) +
                      '. Ban score uses the smaller gain. After ban uses the global gain.'
                    }
                  >
                    <strong className={tone(row.score, 4)}>{formatGain(row.score)}</strong>
                  </MetricHelp>
                </td>
                <td data-label="After ban">{signed(row.after, 4)}</td>
                <td data-label="Enemy">{percent(row.enemy)}</td>
                <td data-label="Ally">{percent(row.ally)}</td>
                <td>
                  <button
                    className="small banAction"
                    disabled={working}
                    aria-label={'Ban ' + names[row.championId]}
                    onClick={() => onBan(row.championId)}
                  >
                    Ban
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {rows.length > limit && (
        <button className="more" onClick={more}>
          Show more
        </button>
      )}
    </>
  );
}
