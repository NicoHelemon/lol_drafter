import type {View} from '../projection/useProjection'
import type {Slot} from '../projection/room'
import { createPortal } from 'react-dom';
import { useMemo } from 'react';
import type { CandidateScore } from '../domain/candidates';
import type { ExceptionalFit } from '../domain/exceptionalPicks';
import { roleName } from '../domain/roles';
import { INDIVIDUAL_DENOMINATOR } from '../domain/scoring';
import { candidateImpact } from '../domain/teamScore';
import { ROLES, type Role, type State, type Team, type Pair } from '../domain/types';
import { names, Portrait } from './Champions';
import { useHintPosition } from './Hint';
import { RoleIcon } from './RoleIcon';
import { draftAdvantage, scoreLabel, scoreTone } from './roomScore';

function AdvantageValue({ value, side }: { value: number | null; side: State['side'] }) {
  const { label, color } = draftAdvantage(value, side);
  return <b className={color}>{label}</b>;
}

export default function ContributionTooltip({
  id, champion, role, team, state, result, pairIndex, fit, view, slot, blocked, automatic, anchor,
}: {
  id: string;
  champion: string;
  role: Role;
  team: Team;
  state: State;
  result: CandidateScore;
  pairIndex?: Map<string, Pair>;
  fit?: ExceptionalFit;
  view:View;slot?:Slot;blocked:boolean;
  automatic: boolean;
  anchor: HTMLElement;
}) {
  const panel = useHintPosition(anchor, 'inspection');
  const replaced = state.picks[team].find(p => p.role === role);
  const selected = replaced?.championId === champion;
  const estimate=slot?.values[champion];
  const value=view.reason?result.value:estimate?.impact??null;
  const historical = useMemo(
    () => selected || !view.reason ? null : candidateImpact(champion, role, team, state, pairIndex),
    [selected, champion, role, team, state, pairIndex,view.reason],
  );
  const impact=historical??(!selected&&view.projection&&estimate?.after!=null?
    {advantageBefore:view.projection.mean,advantageAfter:estimate.after}:null)
  const note=blocked?'Already picked or banned.':estimate?.after===null?'No legal continuation with this pick.':
    slot?.reference===null?'No eligible reference for this role.':slot?.personal&&estimate?.probability===1?'Only available pick in pool':null
  // Both values are allied. advantageChange would reverse the sign for an enemy pick.
  const delta = impact && impact.advantageBefore !== null && impact.advantageAfter !== null
    ? impact.advantageAfter - impact.advantageBefore
    : null;
  const heading = (side: Team) => side === team ? 'With' : 'Against';

  function cell(rowRole: Role, side: Team) {
    const relation = side === team ? 'with' : 'vs';
    const label = heading(side) + ' ' + roleName(rowRole);
    if (side === team && rowRole === role) {
      return <div className="contribution-cell contribution-self" aria-label={label + ': candidate role'}>Self</div>;
    }
    const pick = state.picks[side].find(p => p.role === rowRole && p.championId !== champion);
    if (!pick) {
      return <div className="contribution-cell contribution-empty" aria-label={label + ': no pick'}>—</div>;
    }
    const pair = result.contributions.find(c =>
      c.relation === relation && c.role === rowRole && c.championId === pick.championId
    );
    const value = pair?.delta2 ?? null;
    const name = names[pick.championId];
    const description = pair && `Adjusted directions: candidate → ${name} ${scoreLabel(pair.forward)}, ${name} → candidate ${scoreLabel(pair.reverse)}.`;
    return (
      <div className="contribution-cell" aria-label={`${label} ${name}: ${scoreLabel(value)}`}>
        <Portrait id={pick.championId} />
        <b aria-description={description} className={scoreTone(value)}>
          {scoreLabel(value)}
          {pair?.directions === 1 && <span className="partial-score" aria-label="One direction missing">•</span>}
        </b>
      </div>
    );
  }

  return createPortal(
    <div id={id} ref={panel} className={`contribution-tooltip side-${state.side}`} role="tooltip">
      <div className="contribution-heading">
        <Portrait id={champion} />
        <div className="champion-caption">
          <strong>{names[champion]}</strong>
          <div>
            {roleName(role)}
            {!selected&&<span>{automatic?'Suggested':'Pool'}</span>}
          </div>
        </div>
        <div className="individual-score">
          <small>{view.reason?'Individual score':'Pick impact'}</small>
          <span className="pick-value">{slot&&<small>{slot.personal?'vs. pool average':'vs. role average'}</small>}
          <b className={scoreTone(value)}>{value===null&&!view.reason?'—':scoreLabel(value)}</b></span>
        </div>
      </div>
      <div className="contribution-matrix">
        <div className="contribution-columns">
          <span>Ally team / {heading('ally')}</span>
          <span>Enemy team / {heading('enemy')}</span>
        </div>
        {ROLES.map(rowRole => (
          <div className="contribution-row" key={rowRole}>
            {cell(rowRole, 'ally')}
            <RoleIcon role={rowRole} />
            {cell(rowRole, 'enemy')}
          </div>
        ))}
        <div className="contribution-footer">
          <span>{view.reason?'Sum of interactions ÷ '+INDIVIDUAL_DENOMINATOR:'Revealed interactions'}</span>
          <span>{result.known} / {INDIVIDUAL_DENOMINATOR} pairs</span>
        </div>
        {note&&<div className="coverage-note">{note}</div>}
        {result.complete < result.total && (
          <div className="coverage-note">
            {result.known < result.total && (state.statisticsLoading ? 'Updating scores…' :
              !state.shrinkage ? 'Calibration unavailable.' : 'N/A means no interaction data. ')}
            {result.complete < result.known && <><span className="partial-score">•</span> One direction missing.</>}
          </div>
        )}
        {fit && (
          <div className={`fit-explanation fit-${fit.kind}`}>
            <strong>{fit.kind === 'positive' ? 'Excellent fit' : 'Poor fit'}{!slot&&fit.provisional && ' (Provisional)'}</strong>
            {' '}{slot?`Among the ${fit.kind==='positive'?'strongest':'weakest'} picks for ${roleName(role)}.`:
              <>{Math.abs(fit.gap).toFixed(2)} {fit.kind === 'positive' ? 'above' : 'below'} the typical available {roleName(role)} option.</>}
          </div>
        )}
      </div>
      {impact && (
        <div className="advantage-preview" aria-label="Draft advantage preview">
          <div className="replacement-caption">
            {replaced ? (
              <>
                <span className="preview-champion">
                  <Portrait id={replaced.championId} /><span>{names[replaced.championId]}</span>
                </span>{' '}
                <span className="preview-arrow">→</span>{' '}
                <strong className="preview-champion">
                  <Portrait id={champion} /><span>{names[champion]}</span>
                </strong>
              </>
            ) : (
              <span className="preview-add"><Portrait id={champion} /> Add {names[champion]} to {roleName(role)}</span>
            )}
          </div>
          <div className="advantage-comparison">
            <span>Draft advantage</span>
            <AdvantageValue value={impact.advantageBefore} side={state.side} />
            <span className="preview-arrow">→</span>
            <AdvantageValue value={impact.advantageAfter} side={state.side} />
            {delta !== null && <small className="preview-delta">({scoreLabel(delta).replace('-', '−')})</small>}
          </div>
        </div>
      )}
    </div>,
    document.body,
  );
}
