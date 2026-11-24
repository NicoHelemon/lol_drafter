import {it,expect,vi} from 'vitest';
import {StatisticsCache,mergeRoomStatistics,acceptRoomUpdate,persistedState} from '../src/data/shared';
import {initialState} from '../src/data/provider';
import {copyDraftState} from '../src/domain/stateCopy';
import {toggleRoleCandidate} from '../src/domain/rolePools';
import {score} from '../src/domain/scoring';
import type {Room,Pair} from '../src/domain/types';
const sid='a'.repeat(64);
const pair:Pair={relation:'vs',candidateChampionId:'58',candidateRole:'Top',otherChampionId:'122',otherRole:'Top',delta2:2,games:10000};
function room():Room{const s=initialState('p','Host','ranked');s.phase='live';s.openDraft=true;s.players[0].role='Top';s.players[0].pool=['58','164'];s.dataset={...s.dataset,snapshotId:sid,pairs:[]};s.picks.enemy=[{championId:'122',role:'Top'}];return {id:'one',slug:'one',name:'One',version:1,host_id:'p',state:s};}
function deferred<T>(){let resolve!:(value:T)=>void;const promise=new Promise<T>(done=>{resolve=done;});return {promise,resolve};}
it('publishes core statistics while recommendations are still pending, then preserves the pick on completion',async()=>{
 const reference=deferred<Pair[]>(),r=room();const stages:Room[]=[];
 const cache=new StatisticsCache(async()=>[{candidate_key:'58:Top',pairs:[pair]}],{readReference:()=>reference.promise});
 const pending=cache.hydrate(r,value=>stages.push(value));
 await vi.waitFor(()=>expect(stages).toHaveLength(1));
 expect(stages[0].state.statisticsLoading).toBe(false);expect(stages[0].state.suggestionsLoading).toBe(true);
 expect(score('58','Top',stages[0].state).value).not.toBeNull();expect(stages[0].state.referenceKey).toBeUndefined();
 reference.resolve([pair]);const loaded=await pending;
 expect(loaded.state.referenceKey).toBeDefined();expect(loaded.state.suggestionsLoading).toBe(false);expect(loaded.state.picks).toEqual(r.state.picks);
});
it('shows cached core data without a network wait and reuses pair arrays for unchanged working data',async()=>{
 const r=room(),read=vi.fn(async()=>[{candidate_key:'58:Top',pairs:[pair]}]);const cache=new StatisticsCache(read);
 expect(cache.preview(r).state.statisticsLoading).toBe(true);expect(score('58','Top',cache.preview(r).state).value).toBeNull();
 const loaded=await cache.hydrate(r);const preview=cache.preview({...r,version:2});
 expect(preview.state.statisticsLoading).toBe(false);expect(preview.state.dataset.pairs).toBe(loaded.state.dataset.pairs);
 expect((await cache.hydrate({...r,version:2})).state.dataset.pairs).toBe(loaded.state.dataset.pairs);expect(read).toHaveBeenCalledOnce();
 expect(persistedState(loaded.state)).not.toHaveProperty('statisticsLoading');expect(persistedState(loaded.state)).not.toHaveProperty('suggestionsLoading');
});
it('does not label an unloaded new candidate as an observed zero and does not mix daily snapshots',async()=>{
 const r=room(),cache=new StatisticsCache(async()=>[{candidate_key:'58:Top',pairs:[pair]}]);await cache.hydrate(r);
 const next={...r,state:{...r.state,picks:{...r.state.picks,ally:[{championId:'150',role:'Top' as const}]}}};
 expect(cache.preview(next).state.statisticsLoading).toBe(true);
 const daily={...r,state:{...r.state,dataset:{...r.state.dataset,snapshotId:'b'.repeat(64)}}};
 expect(cache.preview(daily).state.dataset.pairs).toEqual([]);expect(cache.preview(daily).state.statisticsLoading).toBe(true);
});
it('rejects statistics responses from older versions, rooms and snapshots, while keeping the current editable state',()=>{
 const current=room(),loaded={...current,state:{...current.state,dataset:{...current.state.dataset,pairs:[pair]}}};
 expect(mergeRoomStatistics(current,{...loaded,version:0})).toBe(current);
 expect(mergeRoomStatistics(current,{...loaded,id:'two'})).toBe(current);
 expect(mergeRoomStatistics(current,{...loaded,state:{...loaded.state,dataset:{...loaded.state.dataset,snapshotId:'b'.repeat(64)}}})).toBe(current);
 const newerPicks={...current,state:{...current.state,picks:{...current.state.picks,ally:[{championId:'164',role:'Top' as const}]}}};
 const merged=mergeRoomStatistics(newerPicks,loaded)!;expect(merged.state.picks).toBe(newerPicks.state.picks);expect(merged.state.dataset.pairs).toBe(loaded.state.dataset.pairs);
 expect(mergeRoomStatistics(null,loaded)).toBeNull();
});
it('copies editable draft data while retaining immutable large statistics and leaves the source untouched',()=>{
 const s=room().state;s.dataset.pairs=[pair];Object.freeze(s.dataset.pairs);Object.freeze(s.dataset);Object.freeze(s.roleCatalogue);
 const copy=copyDraftState(s);expect(copy.dataset).toBe(s.dataset);expect(copy.shrinkage).toBe(s.shrinkage);expect(copy.roleCatalogue).toBe(s.roleCatalogue);
 expect(copy.players).not.toBe(s.players);expect(copy.players[0].pool).not.toBe(s.players[0].pool);
 copy.players[0].pool.push('150');expect(s.players[0].pool).toEqual(['58','164']);
 const next=toggleRoleCandidate(copy,'ally','Top','58');expect(next.dataset).toBe(s.dataset);expect(next.picks.ally).toEqual([{championId:'58',role:'Top'}]);expect(s.picks.ally).toEqual([]);
});

it('does not roll back a newer realtime selection when an earlier mutation response arrives',()=>{
 const current={...room(),version:4},older={...room(),version:3};
 expect(acceptRoomUpdate(current,older)).toBe(current);expect(acceptRoomUpdate(current,{...current})).toBe(current);
 expect(acceptRoomUpdate(current,{...current,version:5})?.version).toBe(5);
 expect(acceptRoomUpdate(current,null)).toBeNull();
});
it('does not repopulate metadata or working data after leaving a room during a load',async()=>{
 const model=deferred<unknown>(),r=room();const read=vi.fn(async()=>[{candidate_key:'58:Top',pairs:[pair]}]);
 const cache=new StatisticsCache(read,{readCalibration:()=>model.promise});
 const pending=cache.hydrate(r);cache.clear();model.resolve(r.state.shrinkage);await pending;
 expect(read).not.toHaveBeenCalled();expect(cache.preview(r).state.shrinkage).toBeUndefined();expect(cache.preview(r).state.dataset.pairs).toEqual([]);
});
