import type {View} from '../projection/useProjection'
import { SuggestionStar } from './SuggestedPicks';
import type {Slot, SuggestionReason} from '../projection/room'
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
import { contributionLabels, draftAdvantage, scoreLabel, scoreTone } from './roomScore';

function AdvantageValue({ value, side }: { value: number | null; side: State['side'] }) {
  const { label, color } = draftAdvantage(value, side);
  return <b className={color}>{label}</b>;
}

export default function ContributionTooltip({
  id, champion, role, team, state, result, pairIndex, fit, view, slot, blocked, automatic, reason, anchor,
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
  reason?: SuggestionReason;
  anchor: HTMLElement;
}) {
  const panel = useHintPosition(anchor, 'inspection');
  const replaced = state.picks[team].find(p => p.role === role);
  const selected = replaced?.championId === champion;
  const estimate=slot?.values[champion];
  const value=view.reason?result.value:estimate?.individual??null;
  const projection = view.projection;
  const matrix = projection && estimate?.individual != null
    ? projection.interactions.subarray(estimate.offset, estimate.offset + projection.fixed.length)
    : null;
  let revealed = 0, estimated = 0;
  if (matrix && projection) {
    for (const [index, interaction] of matrix.entries()) {
      if (projection.fixed[index]) revealed += interaction;
      else estimated += interaction;
    }
  }
  const parts = matrix && value !== null
    ? contributionLabels(value, revealed / INDIVIDUAL_DENOMINATOR, estimated / INDIVIDUAL_DENOMINATOR)
    : null;
  const historical = useMemo(
    () => selected || !view.reason ? null : candidateImpact(champion, role, team, state, pairIndex),
    [selected, champion, role, team, state, pairIndex,view.reason],
  );
  const impact=historical??(!selected&&view.projection&&estimate?.after!=null?
    {advantageBefore:view.projection.mean,advantageAfter:estimate.after}:null)
  const note = blocked ? 'Already picked or banned.' :
    estimate?.after === null ? 'No legal continuation with this pick.' : null;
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
    if (!pick && matrix) {
      const interaction = matrix[ROLES.indexOf(rowRole) + (side === 'enemy' ? ROLES.length : 0)];
      return (
        <div className="contribution-cell contribution-estimated" aria-label={label + ' estimated ' + scoreLabel(interaction)}>
          <span>Estimated</span>
          <b className={scoreTone(interaction)}>{scoreLabel(interaction)}</b>
        </div>
      );
    }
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
        <strong className="champion-caption">{names[champion]}</strong>
        <div className="individual-score">
          <small>Individual score</small>
          <b className={scoreTone(value)}>{value===null&&!view.reason?'—':scoreLabel(value)}</b>
        </div>
        <span>{roleName(role)}</span>
        {parts ? <><span>Revealed</span><span className="part-value">{parts[0]}</span></> : <span className="empty-part" />}
        <span className="pick-origin">
          {!selected && (automatic
            ? <><SuggestionStar />{reason ? <><span className="suggestion-sr">Suggested pick, </span>{reason}</> : 'Suggested'}</>
            : 'Pool')}
        </span>
        {parts && <><span>Estimated</span><span className="part-value">{parts[1]}</span></>}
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
        {matrix && result.total === 0 && <div className="coverage-note">
          Compatibility with likely drafts based on {projection!.slots.some(s => s.personal)
            ? 'available pools and Solo Queue rates for unknown roles.' : 'Solo Queue pick rates.'}
        </div>}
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
            {slot ? (fit.kind === 'positive' ? ' · Top 5% for this role' : ' · Bottom 5% for this role') :
              <>{' '}{Math.abs(fit.gap).toFixed(2)} {fit.kind === 'positive' ? 'above' : 'below'} the typical available {roleName(role)} option.</>}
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
            {delta !== null && <small className={`preview-delta ${scoreTone(delta)}`}>({scoreLabel(delta).replace('-', '−')})</small>}
          </div>
        </div>
      )}
    </div>,
    document.body,
  );
}
