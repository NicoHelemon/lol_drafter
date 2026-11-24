import type {State} from './types';

// Statistics are immutable working data, not part of an editable draft. Keep
// their references while isolating every mutable pick, pool and history entry.
export function copyDraftState(state:State):State {
 const {dataset,shrinkage,roleCatalogue,...editable}=state;
 return {...structuredClone(editable),dataset,shrinkage,roleCatalogue};
}
