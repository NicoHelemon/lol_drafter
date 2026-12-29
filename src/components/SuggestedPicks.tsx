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
          {projected ? (
            <>
              {prioritize ? (
                <p>
                  <strong>
                    <SuggestionStar /> Best pick
                  </strong>{' '}
                  gives this team the highest projected draft advantage among eligible picks. If it also ranks
                  first by probability, only Best pick is shown.
                </p>
              ) : (
                <p>With Prioritize fit off, suggestions follow pick probability alone.</p>
              )}
              <p>
                <strong>
                  <SuggestionStar /> Most likely pick
                </strong>{' '}
                ranks first by pick probability for this role in the current draft.
              </p>
              {prioritize && (
                <p>
                  <strong>
                    <SuggestionStar /> Balanced pick
                  </strong>{' '}
                  combines popularity with a positive gain in team advantage over the baseline for this role.
                </p>
              )}
              <p>
                <strong>
                  <SuggestionStar /> 2nd most likely pick
                </strong>
                , <strong>3rd most likely pick</strong>, etc. The number shows the probability rank among all
                eligible champions for this role, including those in your pool.
              </p>
            </>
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
