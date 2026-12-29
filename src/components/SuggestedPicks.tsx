import { useId } from 'react';
import { usePoolExpansion } from './BoardPopover';

export function SuggestionStar() {
  return (
    <svg className="suggestion-star" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M12 1.3 15.1 9h8.1l-6.4 5.1 2.4 8L12 17.5l-7.2 4.6 2.4-8L.8 9h8.1Z" />
    </svg>
  );
}

export default function SuggestedPicks({
  prioritize,
  projected,
}: {
  prioritize: boolean;
  projected: boolean;
}) {
  const { trigger, grid, open } = usePoolExpansion();
  const id = useId();
  return (
    <div className="board-pop suggestion-legend">
      <button {...trigger} aria-controls={id}>
        <SuggestionStar /> Suggested picks
      </button>
      {open && (
        <div {...grid} className="board-flyout" id={id}>
          <p>
            Your pool gets the first available spots. Suggestions fill the rest. All displayed candidates are
            then sorted together by Individual score.
          </p>
          {projected && prioritize && (
            <>
              <p>
                <strong>
                  <SuggestionStar /> Best for team
                </strong>{' '}
                gives this team the best projected draft advantage among eligible picks.
              </p>
              <p>
                <strong>
                  <SuggestionStar /> Most popular
                </strong>{' '}
                is the most likely pick for this role after accounting for Solo Queue pick rates and the other
                roles.
              </p>
              <p>
                <strong>
                  <SuggestionStar /> Balanced pick
                </strong>{' '}
                balances popularity with a positive effect on this team’s projected advantage.
              </p>
            </>
          )}
          {projected ? (
            <p className={prioritize ? 'frequency-fill' : undefined}>
              <strong>
                <SuggestionStar /> By popularity
              </strong>{' '}
              {prioritize
                ? 'fills remaining spots by frequency when no further pick offers a positive gain.'
                : 'uses frequency alone to choose suggestions while Prioritize fit is off.'}
            </p>
          ) : (
            <p>
              Without projections, suggestions use{' '}
              {prioritize ? 'revealed interactions and popularity' : 'popularity alone'}.
            </p>
          )}
          <p>
            Picks, bans and pool edits can change suggestions. Showing a suggestion leaves your pool and the
            forecast unchanged.
          </p>
        </div>
      )}
    </div>
  );
}
