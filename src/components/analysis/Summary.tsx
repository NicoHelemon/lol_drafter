import { useEffect, useId, useState } from 'react';
import type { Answer, Frame } from '../../analysis/workspace';
import { formatIndex, signed, tone } from '../../analysis/presentation';
import { seatPool } from '../../analysis/teams';
import { ROLES } from '../../domain/types';
import { INDIVIDUAL_DENOMINATOR } from '../../domain/scoring';
import { scoreLabel, scoreTone } from '../roomScore';
import { roleName } from '../../domain/roles';
import { Dialog, Icon, Face, RolePic } from './UI';
import { MetricHelp, CoverageWarning } from '../AnalysisHelp';
import { names } from '../Champions';

const labels = [
  ['mean', 'Expected advantage', 'Weighted average of Draft advantage across legal scenarios. Positive values favor allies.'],
  [
    'worst10Average',
    'Worst 10% average',
    'Average advantage in the least favorable 10% of scenarios, including partial probability at the boundary.',
  ],
  ['favorable', 'Favorable drafts', 'Share of scenarios where Draft advantage is strictly positive. This is not a win probability.'],
] as const;
export function capture(frame: Frame, answer: Answer, snapshot: string) {
  const { mean, worst10Average, favorable, N, meanMethod, method } = answer.result;
  return { frame, snapshot, mean, worst10Average, favorable, N, meanMethod, method, fixed: !!answer.fixed };
}
export type Reference = ReturnType<typeof capture>;
function changes(a: Frame, b: Frame) {
  const result: string[] = [];
  for (const side of ['ally', 'enemy'] as const)
    for (const r of ROLES) {
      const old = a[side].seats[r],
        next = b[side].seats[r],
        key = (side === 'enemy' ? 'Enemy ' : 'Ally ') + roleName(r);
      const pick = (f: Frame) =>
        (side === 'ally' ? f.detail?.picks.find((p) => p.role === r)?.championId : undefined) ??
        f[side].seats[r].fixed;
      if (pick(a) !== pick(b))
        result.push(key + ' ' + (names[pick(a) ?? ''] ?? 'Open') + ' → ' + (names[pick(b) ?? ''] ?? 'Open'));
      if (old.player?.identity.id !== next.player?.identity.id) result.push(key + ' player changed');
      if (seatPool(old, r).join() !== seatPool(next, r).join()) result.push(key + ' pool changed');
    }
  for (const id of b.bans) if (!a.bans.includes(id)) result.push('Banned ' + names[id]);
  for (const id of a.bans) if (!b.bans.includes(id)) result.push('Unbanned ' + names[id]);
  if (a.seed !== b.seed) result.push('Seed changed');
  if (!!a.detail !== !!b.detail) result.push(b.detail ? 'Inspecting a recommendation' : 'Using board selections');
  return result.length ? result : ['Unchanged configuration'];
}
const value = (v: number, pct: boolean) => (pct ? (100 * v).toFixed(1) + '%' : formatIndex(v));
const delta = (d: number, pct: boolean) => (
  <span className={'change ' + tone(pct ? 100 * d : d, pct ? 1 : 3)}>
    {pct ? signed(100 * d, 1) + '%' : formatIndex(d)}
  </span>
);
function context(s: Reference) {
  return (
    (s.method === 'exact' ? 'Exact' : s.meanMethod === 'exact' ? 'Exact mean, simulated distribution' : 'Estimated mean and distribution') +
    ' / ' +
    s.N.toLocaleString('en-US') +
    (s.method === 'exact' ? ' matchups' : ' draws') +
    ' / Seed ' +
    s.frame.seed +
    (s.frame.detail ? ' / Inspected composition' : ' / Board')
  );
}
export function Summary({
  now,
  reference,
  set,
  restore,
  answer,
}: {
  now: Reference;
  reference?: Reference;
  set: (r?: Reference) => void;
  restore: () => void;
  answer: Answer;
}) {
  const [compare, show] = useState(false);
  const ref = reference?.snapshot === now.snapshot ? reference : undefined;
  const diff = ref ? changes(ref.frame, now.frame) : [];
  const shared = ref?.fixed || now.fixed ? 1 : 3;
  return (
    <>
      <div className={'metrics analysis-metrics ' + (now.fixed ? 'single' : '')}>
        {labels.slice(0, now.fixed ? 1 : 3).map(([key, label, help], i) => (
          <div key={key} className="metric">
            <div>
              <MetricHelp text={now.fixed ? 'Allied team score minus enemy team score for this matchup.' : help}>
                {now.fixed ? 'Draft advantage' : label}
              </MetricHelp>
            </div>
            <div>
              <strong className={!i ? tone(now[key]) : ''}>{value(now[key], i === 2)}</strong>
              {ref && i < shared && delta(now[key] - ref[key], i === 2)}
            </div>
          </div>
        ))}
        {now.fixed && (
          <div className="certain">
            <b>Both compositions are determined</b>
            <small>Only one legal matchup remains.</small>
          </div>
        )}
        <div className="method">
          <small>
            {now.fixed
              ? 'Fixed matchup'
              : answer.result.symmetric
                ? 'Symmetric pools'
                : answer.result.allyTeams
                  ? 'Pool analysis'
                  : 'Fixed allies, variable enemies'}{' '}
            <CoverageWarning coverage={answer.result.coverage.overall} />
          </small>
          <small>
            {now.method === 'exact' ? 'Exact' : now.meanMethod === 'exact' ? 'Exact mean' : 'Estimated mean'} / {now.N.toLocaleString('en-US')}{' '}
            {now.method === 'exact' ? (now.N === 1 ? 'matchup' : 'matchups') : 'draws'}
          </small>
          <button className="plain" onClick={() => set(now)}>
            <Icon name="link" size={14} />
            {ref ? 'Replace reference' : 'Set as reference'}
          </button>
        </div>
      </div>
      {now.meanMethod === 'monte-carlo' && (
        <p role="status" className="analysis-interpretation">
          Exact calculation unavailable. Expected advantage, pick statistics and bans are estimated from the simulation.
        </p>
      )}
      {ref && (
        <div className="compare">
          <Icon name="link" />
          <b>vs reference</b>
          <span data-hint={diff.join(' / ')}>
            {diff.slice(0, 2).join(' / ')}
            {diff.length > 2 && ' and ' + (diff.length - 2) + ' more'}
          </span>
          <button className="small" onClick={() => show(true)}>
            Compare
          </button>
          <button className="ib" aria-label="Clear reference" onClick={() => set()}>
            <Icon name="close" />
          </button>
        </div>
      )}
      {compare && ref && (
        <Dialog title="Compare" label="Compare" style="large" close={() => show(false)}>
          <p>{diff.join(' / ')}</p>
          <div className="tablebox">
            <table>
              <thead>
                <tr>
                  <th>Metric</th>
                  <th>Reference</th>
                  <th>Current</th>
                  <th>Change</th>
                </tr>
              </thead>
              <tbody>
                {labels.slice(0, shared).map(([k, label], i) => (
                  <tr key={k}>
                    <td>{shared === 1 ? 'Draft advantage' : label}</td>
                    <td>{value(ref[k], i === 2)}</td>
                    <td>{value(now[k], i === 2)}</td>
                    <td>{delta(now[k] - ref[k], i === 2)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p>
            Reference / {context(ref)}
            <br />
            Current / {context(now)}
          </p>
          <p>
            Differences use unrounded results.
            {(ref.meanMethod === 'monte-carlo' || now.meanMethod === 'monte-carlo')
              ? ' Changes in estimated values can reflect sampling noise.'
              : shared > 1 && (ref.method === 'monte-carlo' || now.method === 'monte-carlo')
                ? ' Only Worst 10% average and Favorable drafts can vary with sampling here.'
                : null}
          </p>
          <div className="modalfoot">
            <button
              className="plain"
              onClick={() => {
                set();
                show(false);
              }}
            >
              Clear reference
            </button>
            <button
              className="primary"
              onClick={() => {
                show(false);
                restore();
              }}
            >
              Restore reference
            </button>
          </div>
        </Dialog>
      )}
    </>
  );
}

type FixedRows = NonNullable<Answer['fixed']>;

function Interactions({ rows, index }: { rows: FixedRows; index: number }) {
  const [active, select] = useState<number | null>(null);
  const readout = useId();
  const current = rows[index];
  const champion = names[current.id];

  // Hover can reveal the detail while keyboard focus is outside the matrix.
  useEffect(() => {
    if (active === null) return;
    function clear(event: KeyboardEvent) {
      if (event.key === 'Escape') select(null);
    }
    document.addEventListener('keydown', clear);
    return () => document.removeEventListener('keydown', clear);
  }, [active]);

  const cells = current.pairs.map((pair, i) => {
    if (!pair) return null;
    const other = names[rows[i].id];
    const synergy = index < 5 === i < 5;
    const { value, contribution, directions } = pair;
    const color = scoreTone(value);
    const effect =
      value === null
        ? 'Unknown interaction'
        : color === 'neutral'
          ? 'Neutral at this precision'
          : synergy
            ? value > 0
              ? 'Helps both champions'
              : 'Hurts both champions'
            : 'Favors ' + (value > 0 ? champion : other);
    return {
      title: champion + (synergy ? ' + ' : ' vs ') + other,
      effect,
      value: value === null ? 'Unknown' : scoreLabel(value),
      color,
      directions,
      contribution: contribution === null ? 'Unknown' : formatIndex(contribution),
      contributionTone: contribution === null ? '' : tone(contribution),
    };
  });
  const detail = active === null ? null : cells[active];
  const contributionLabel = 'Contribution to allied advantage';
  return (
    <>
      <div className="sectionhead pair-header">
        <h3>Interactions for {champion}</h3>
        <small>
          Sum ÷ {INDIVIDUAL_DENOMINATOR} = <b className={tone(current.score)}>{formatIndex(current.score)}</b>
        </small>
      </div>
      <div className="matrix-grid">
        {cells.map((cell, i) => {
          const face = <Face id={rows[i].id} />;
          if (!cell)
            return (
              <div key={i}>
                {face}
                <b>Self</b>
              </div>
            );
          return (
            <button
              key={i}
              type="button"
              aria-pressed={active === i}
              aria-controls={readout}
              aria-label={`${cell.title}, ${roleName(ROLES[i % 5])}, ${cell.value} for ${champion}. ${cell.effect}. ${contributionLabel} ${cell.contribution}. ${cell.directions} of 2 directions.`}
              onPointerEnter={(event) => {
                if (event.pointerType === 'mouse') select(i);
              }}
              onFocus={() => select(i)}
              onClick={() => select(i)}
            >
              {face}
              <b className={cell.color}>{cell.value}</b>
              <small>{cell.directions}/2 directions</small>
            </button>
          );
        })}
      </div>
      <div className="pair-readout" id={readout} role="status" aria-atomic="true">
        {detail ? (
          <>
            <span>
              <strong>{detail.title}</strong>
              <span>{detail.effect}</span>
            </span>
            <span>
              {contributionLabel} <b className={detail.contributionTone}>{detail.contribution}</b>
            </span>
          </>
        ) : (
          'Select a pair to see its contribution to allied advantage.'
        )}
      </div>
    </>
  );
}

export function Fixed({ answer }: { answer: Answer }) {
  const [index, focus] = useState(0),
    rows = answer.fixed!;
  const current = rows[index];
  return (
    <div className="fixedcomp">
      <section className="card fixedteams">
        <div className="sectionhead">
          <h3>
            <MetricHelp text="Each score sums the nine interactions from this champion's perspective and divides by nine, as in Rooms. Select a portrait to inspect its interactions.">
              Individual scores
            </MetricHelp>
          </h3>
        </div>
        {[0, 1].map((s) => (
          <div key={s} className={'fixedrow side' + s}>
            <b>{s ? 'Enemy' : 'Ally'}</b>
            {ROLES.map((role, r) => {
              const i = s * 5 + r,
                p = rows[i];
              return (
                <button
                  key={role}
                  className={'pairbutton ' + (i === index ? 'on' : '')}
                  aria-pressed={i === index}
                  aria-label={names[p.id] + ' ' + roleName(role)}
                  onPointerEnter={(e) => {
                    if (e.pointerType === 'mouse') focus(i);
                  }}
                  onFocus={() => focus(i)}
                  onClick={() => focus(i)}
                >
                  <RolePic role={role} />
                  <Face id={p.id} />
                  {names[p.id]}
                  <b className={tone(p.score)}>{formatIndex(p.score)}</b>
                </button>
              );
            })}
          </div>
        ))}
        <Interactions key={current.id} rows={rows} index={index} />
      </section>
      <section className="card contrib">
        <h3>Draft advantage</h3>
        {Object.entries({
          allies: 'Ally synergies',
          matchups: 'Matchups',
          enemies: 'Enemy synergies (signed)',
          sum: 'Total',
        }).map(([k, label]) => (
          <div className="fact" key={k}>
            <span>{label}</span>
            <b>{formatIndex(answer.result.contributions[k as keyof typeof answer.result.contributions])}</b>
          </div>
        ))}
        <p>
          Each interaction counts once, with weight 2/45. Enemy synergies enter with the opposite sign. Unknown
          pairs contribute zero.
        </p>
        <small>
          {answer.result.coverage.overall.missing} unknown pairs / {answer.result.coverage.overall.one} one
          direction / {answer.result.coverage.overall.two} both directions
        </small>
      </section>
    </div>
  );
}
