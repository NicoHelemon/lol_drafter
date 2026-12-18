import {initialState} from '../../src/data/provider';
import {ROLES, type State, type Pick, type Pair} from '../../src/domain/types';

export function synergy(a:Pick,b:Pick,delta2:number): Pair {
  return {relation:'with',candidateRole:a.role,candidateChampionId:a.championId,otherRole:b.role,otherChampionId:b.championId,games:625,delta2};
}

// A single observed direction per pair. All initial synergies are real zeros.
export function swapFixture(n=5):State {
  const state=initialState('local-player','Observer','ranked');
  state.phase='live';
  state.openDraft=true;
  const ids=['58','64','103','202','412'].slice(0,n);
  state.picks.ally=ids.map((championId,i)=>({championId,role:ROLES[i]}));
  state.rolePools={ally:Object.fromEntries(ROLES.map(role=>[role,ids]))};
  state.dataset.pairs=[];
  for(const [i,a] of ids.entries()) for(const [j,b] of ids.entries()) {
    if(i>=j)continue;
    for(const role of ROLES.slice(0,n)) for(const other of ROLES.slice(0,n)) {
      if(role===other)continue;
      state.dataset.pairs.push(synergy({championId:a,role},{championId:b,role:other},
        Number(role!==ROLES[i])+Number(other!==ROLES[j])));
    }
  }
  return state;
}
