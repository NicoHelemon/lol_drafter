import { createPortal } from 'react-dom';
import { useLayoutEffect, useRef, useState, useMemo } from 'react';
import type { CandidateScore } from '../domain/candidates';
import {scoreLabel,scoreTone} from './roomScore';
import { ROLES, type Role, type State, type Team, type Pair } from '../domain/types';
import { roleName } from '../domain/roles';
import { RoleIcon } from './RoleIcon';
import { names, Portrait } from './Champions';
import {candidateImpact} from '../domain/teamScore';
import type {ExceptionalFit} from '../domain/exceptionalPicks';

export default function ContributionTooltip({ id, champion, role, team, state, result, pairIndex, fit, bestFit=false, anchor }: {
  fit?:ExceptionalFit;bestFit?:boolean;
  id: string; champion: string; role: Role; team: Team; state: State; result: CandidateScore; pairIndex?:Map<string,Pair>; anchor: HTMLElement;
}) {
  const panel = useRef<HTMLDivElement>(null);
  const [position, setPosition] = useState({ left: 8, top: 8, visibility: 'hidden' as 'hidden' | 'visible' });
  useLayoutEffect(() => {
    const update = () => {
      const box = anchor.getBoundingClientRect(), rect = panel.current!.getBoundingClientRect();
      const below = box.bottom + 8;
      const fitsBelow=below+rect.height<=innerHeight-8;
      const beside=!fitsBelow&&box.top<rect.height+16;
      const x=beside&&box.right+rect.width+16<=innerWidth?box.right+8:
        beside&&box.left>=rect.width+16?box.left-rect.width-8:box.left+box.width/2-rect.width/2;
      setPosition({
        left: Math.max(8, Math.min(innerWidth - rect.width - 8, x)),
        top: Math.max(8, fitsBelow?below:beside?Math.min(innerHeight-rect.height-8,box.top-rect.height/2):box.top-rect.height-8),
        visibility: 'visible',
      });
    };
    update(); window.addEventListener('resize', update); window.addEventListener('scroll', update, true);
    return () => { window.removeEventListener('resize', update); window.removeEventListener('scroll', update, true); };
  }, [anchor, result]);
  const other: Team = team === 'ally' ? 'enemy' : 'ally';
  const impact=useMemo(()=>candidateImpact(champion,role,team,state,pairIndex),[champion,role,team,state,pairIndex]);
  const selected=state.picks[team].some(p=>p.role===role&&p.championId===champion);
  const replaced=state.picks[team].find(p=>p.role===role);
  function cell(rowRole: Role, relation: 'with' | 'vs') {
    const ownRole = relation === 'with' && rowRole === role;
    const pick = ownRole ? undefined : state.picks[relation === 'with' ? team : other].find(p => p.role === rowRole && p.championId !== champion);
    const contribution=pick?result.contributions.find(c=>c.relation===relation&&c.role===rowRole&&c.championId===pick.championId):undefined;
    const value=contribution?.delta2??null;
    const explanation=contribution?`Adjusted directions: candidate → ${names[pick!.championId]} ${scoreLabel(contribution.forward)}; ${names[pick!.championId]} → candidate ${scoreLabel(contribution.reverse)}. ${contribution.directions<2?'Missing directions contribute zero before combining.':''}`:undefined;
    return <div className={`contribution-cell ${relation}${ownRole ? ' contribution-self' : ''}`}
      aria-label={`${relation === 'with' ? 'With' : 'Against'} ${roleName(rowRole)}${ownRole ? ': candidate role' : pick ? ` ${names[pick.championId]}: ${scoreLabel(value)}` : ': no pick'}`}>
      {pick ? <Portrait id={pick.championId} /> : <span className="contribution-empty" aria-hidden="true">{ownRole ? '' : '—'}</span>}
      <b title={explanation} className={scoreTone(value)}>{pick ? scoreLabel(value) : '—'}{contribution?.directions===1&&<span className="partial-score" aria-label="One direction missing">•</span>}</b>
    </div>;
  }
  return createPortal(<div id={id} ref={panel} className={`contribution-tooltip side-${state.side}`} role="tooltip" style={position}>
    <div className="contribution-heading"><strong>{names[champion]} <span>({roleName(role)})</span></strong><div className="individual-score"><small>Individual score</small><b className={scoreTone(result.value)}>{scoreLabel(result.value)}</b></div></div>
    {bestFit&&<p className="best-fit-explanation">★ Best fit{result.total<9||result.complete<result.total?' (Provisional)':''} — one of the three highest adjusted scores for {team==='ally'?'your':'the enemy'} team at this role in the current draft. At least 5,000 role games and at least one direction available for each current interaction.</p>}
    {fit&&<div className={`fit-explanation fit-${fit.kind}`}>
      <strong>{fit.kind==='positive'?'Excellent fit':'Poor fit'}{fit.provisional?' (Provisional)':''}</strong>
      <span>{fit.kind==='positive'?'An exceptionally favorable':'A particularly unfavorable'} pick for {team==='ally'?'your':'the enemy'} team. {Math.abs(fit.gap).toFixed(2)} {fit.kind==='positive'?'above':'below'} the typical available {roleName(role)} option.</span>
      {fit.provisional&&<small>Based on {fit.total}/9 other champions. This can change as the draft fills.</small>}
    </div>}
    <div className="contribution-columns"><span>Ally team / {team==='ally'?'With':'Against'}</span><span>Enemy team / {team==='enemy'?'With':'Against'}</span></div>
    <div className="contribution-matrix">{ROLES.map(rowRole => <div className="contribution-row" key={rowRole}>{cell(rowRole,team==='ally'?'with':'vs')}
      <RoleIcon role={rowRole}/>
      {cell(rowRole,team==='enemy'?'with':'vs')}</div>)}</div>
    <div className="contribution-footer">{result.known}/{result.total} pairs and {result.known+result.complete}/{result.total*2} directions <span>Score = sum of bidirectional values / 9</span></div>
    {result.complete<result.total&&<small>Missing directions contribute zero; N/A is not an observed neutral interaction.</small>}
    {result.total===0&&<small>No other champions revealed yet.</small>}
    {impact&&<div className="team-impact" aria-label="Team score preview">
      {selected?<div><span>Current team</span><b>{scoreLabel(impact.after.value)}</b></div>:<>
        <strong className="replacement-caption">{replaced?`${names[replaced.championId]} → ${names[champion]}`:`Add ${names[champion]} to ${roleName(role)}`}</strong>
        <div className="team-comparison"><span>Current team<b>{scoreLabel(impact.before.value)}</b></span><span aria-hidden="true">→</span><span>With {names[champion]}<b>{scoreLabel(impact.after.value)}</b></span></div>
        <div><span>Team score change</span><b className={scoreTone(impact.change)}>{scoreLabel(impact.change)}{impact.change===null?'':impact.change<0?' ↓':impact.change>0?' ↑':' —'}</b></div>
        <div><span>{team==='ally'?'Ally':'Enemy'} advantage change</span><b className={scoreTone(impact.advantageChange)}>{scoreLabel(impact.advantageChange)}</b></div>
      </>}
      <small>{impact.after.provisional?'Provisional: ':''}{impact.after.scored}/{impact.after.picks} picks scored, {impact.after.known}/{impact.after.total} pairs</small>
    </div>}
  </div>, document.body);
}
