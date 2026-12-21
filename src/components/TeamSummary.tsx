import { isRankedEnemy } from '../domain/progression';
import type { State, Team } from '../domain/types';
import { teamScore } from '../domain/teamScore';
import { scoreLabel, scoreTone } from './roomScore';
import { Icon } from './Visual';
import BoardPopover from './BoardPopover';

export default function TeamSummary({
  team,
  state,
  result = teamScore(team, state),
}: {
  team: Team;
  state: State;
  result?: ReturnType<typeof teamScore>;
}) {
  const ally = team === 'ally';
  const side = ally ? state.side : state.side === 'blue' ? 'red' : 'blue';
  const name = isRankedEnemy(state, team) ? undefined : state.lineupTeams?.[team]?.name;
  return (
    <div
      className={'team-summary ' + side}
      role="group"
      aria-label={`${ally ? 'Ally team' : 'Enemy team'} score`}
    >
      <div className="score-title" data-hint={name}>
        <Icon name="team" />
        <b>{name || (ally ? 'Allies' : 'Enemies')}</b>
        <span>{name ? (ally ? 'Allies' : 'Enemies') : side === 'blue' ? 'Blue Side' : 'Red Side'}</span>
      </div>
      <div className="score-total">
        <strong className={scoreTone(result.value)}>{scoreLabel(result.value)}</strong>
        <BoardPopover
          className="coverage"
          title="Score coverage"
          label={
            <>
              {result.picks}/5 picks <Icon name="info" size={12} />
            </>
          }
        >
          {result.provisional || result.value === null ? 'Provisional: ' : ''}
          {result.picks}/5 picks ({result.scored} scored, {result.known}/{result.total} pairs)
          <div>
            {result.known + result.complete}/{result.total * 2} interaction directions available. Missing
            directions contribute zero.
          </div>
        </BoardPopover>
      </div>
    </div>
  );
}
