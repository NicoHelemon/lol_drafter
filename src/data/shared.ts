import type { Dataset, Pair, Room, ShrinkageModel,RoleCatalogue } from '../domain/types';
import {validateCatalogue} from '../domain/catalogue';
import {automaticPool} from '../domain/automaticCandidates';
import {rolePoolEntries} from '../domain/rolePools';
import {validateModel} from '../domain/shrinkage';
import { championIds } from './provider';
import {referenceContextKey} from '../domain/exceptionalPicks';
import {pairKey} from '../domain/scoring';
import type {Pick} from '../domain/types';
import { importDataset } from './import';

export interface Shard { candidate_key: string; pairs: Pair[] }
type ReadShards = (snapshot: string, keys: string[]) => Promise<Shard[]>;

// An omitted shard differs from a successfully loaded empty list.
const absentShard: Pair[] = [];

// One cache per browser session, keyed by immutable snapshot AND candidate/role.
// No cache entry is reused across daily snapshots. Failures may be retried.
export class StatisticsCache {
  private epoch=0;
  private entries = new Map<string, { pairs: Pair[]; expires: number }>();
  private pending = new Map<string, Promise<Pair[]>>();
  private capacity: number;
  private ttlMs: number;
  private now: () => number;
  private resolvedModels=new Map<string,ShrinkageModel>();
  private resolvedCatalogues=new Map<string,RoleCatalogue>();
  private resolvedReferences=new Map<string,Pair[]>();
  private compositions=new Map<string,{arrays:Pair[][];pairs:Pair[]}>();
  private models=new Map<string,Promise<ShrinkageModel|undefined>>();
  private readCalibration?: (snapshot:string)=>Promise<unknown>;
  private catalogues=new Map<string,Promise<RoleCatalogue|undefined>>();
  private references=new Map<string,Promise<Pair[]>>();
  private readReference?: (snapshot:string,picks:Pick[])=>Promise<unknown>;
  private readCatalogue?: (snapshot:string)=>Promise<unknown>;
  constructor(private read: ReadShards, options: { capacity?: number; ttlMs?: number; now?: () => number; readCalibration?:(snapshot:string)=>Promise<unknown>;readCatalogue?:(snapshot:string)=>Promise<unknown>;readReference?:(snapshot:string,picks:Pick[])=>Promise<unknown> } = {}) {
    this.capacity = options.capacity ?? 128;
    this.ttlMs = options.ttlMs ?? 30 * 60_000;
    this.now = options.now ?? Date.now;
    this.readCalibration=options.readCalibration;
    this.readCatalogue=options.readCatalogue;
    this.readReference=options.readReference;
    if (!Number.isInteger(this.capacity) || this.capacity < 1 || !Number.isFinite(this.ttlMs) || this.ttlMs <= 0) throw Error('Invalid cache limits');
  }

  clear() {
    this.epoch++;
    this.entries.clear();
    this.pending.clear();
    this.models.clear();
    this.catalogues.clear();
    this.references.clear();
    this.resolvedModels.clear();this.resolvedCatalogues.clear();this.resolvedReferences.clear();this.compositions.clear();
  }

  // Use the same pending requests and LRU without adding alternative roles
  // to the Room's score, candidate or reference arrays.
  async swapFragments(dataset: Dataset, keys: string[]) {
    if (!dataset.snapshotId || !keys.length) return [];
    const arrays = await this.fragments(dataset,keys,true);
    if (arrays.includes(absentShard)) throw Error('Incomplete swap data');
    return arrays;
  }

  private async fragments(dataset: Dataset, keys: string[], retryAbsent = false) {
    // Keep this hydration's promises even if a larger request evicts LRU entries.
    const values = new Map<string, Promise<Pair[]>>();
    for (const [key, entry] of this.entries) if (entry.expires <= this.now()) this.entries.delete(key);
    const missing = keys.filter(key => {
      const cacheKey = `${dataset.snapshotId}/${key}`, entry = this.entries.get(cacheKey);
      if (entry && (!retryAbsent || entry.pairs !== absentShard)) {
        this.entries.delete(cacheKey);
        this.entries.set(cacheKey, entry);
        values.set(key, Promise.resolve(entry.pairs));
      } else if (this.pending.has(cacheKey)) values.set(key, this.pending.get(cacheKey)!);
      return !values.has(key);
    });
    for (let i = 0; i < missing.length; i += 40) {
      const batch = missing.slice(i, i + 40), snapshot = dataset.snapshotId!;
      const request = Promise.resolve().then(() => this.read(snapshot, batch)).then(rows => {
        const found = new Map<string, Pair[]>();
        for (const row of rows) {
          if (!batch.includes(row.candidate_key) || found.has(row.candidate_key)) throw Error('Unexpected statistics shard');
          const verified = importDataset(JSON.stringify({ ...dataset, pairs: row.pairs }), 'json', championIds);
          if (verified.pairs.some(p => `${p.candidateChampionId}:${p.candidateRole}` !== row.candidate_key)) throw Error('Mixed statistics shards');
          found.set(row.candidate_key, verified.pairs);
        }
        return found;
      });
      for (const key of batch) {
        const cacheKey = `${snapshot}/${key}`;
        const value = request.then(rows => {
          const pairs = rows.get(key) ?? absentShard;
          if (this.pending.get(cacheKey) === value) {
            this.entries.set(cacheKey, { pairs, expires: this.now() + this.ttlMs });
            while (this.entries.size > this.capacity) this.entries.delete(this.entries.keys().next().value!);
          }
          return pairs;
        }).finally(() => {
          if (this.pending.get(cacheKey) === value) this.pending.delete(cacheKey);
        });
        this.pending.set(cacheKey, value);
        values.set(key, value);
      }
    }
    return Promise.all(keys.map(key=>values.get(key)!));
  }

  private keys(room:Room,catalogue?:RoleCatalogue){
    return [...new Set([
      ...rolePoolEntries(room.state).flatMap(p=>automaticPool({...room.state,roleCatalogue:catalogue},p.team,p.role,false).map(id=>`${id}:${p.role}`)),
      ...Object.values(room.state.picks).flat().map(p=>`${p.championId}:${p.role}`),
    ])].sort();
  }

  private compose(key:string,arrays:Pair[][]){
    const previous=this.compositions.get(key);
    if(previous&&previous.arrays.length===arrays.length&&arrays.every((a,i)=>a===previous.arrays[i]))return previous.pairs;
    const pairs=arrays.length===1?arrays[0]:[...new Map(arrays.flat().map(p=>[pairKey(p),p])).values()];
    this.compositions.set(key,{arrays,pairs});
    while(this.compositions.size>4)this.compositions.delete(this.compositions.keys().next().value!);
    return pairs;
  }

  // Synchronous, network-free view of a newly accepted room. Selection is never
  // held back by statistics. Missing core data is explicitly loading, not zero.
  preview(room:Room):Room {
    const dataset=room.state.dataset,sid=dataset.snapshotId;if(!sid)return room;
    const model=this.readCalibration?this.resolvedModels.get(sid):room.state.shrinkage;
    const catalogue=this.readCatalogue?this.resolvedCatalogues.get(sid):room.state.roleCatalogue;
    const keys=this.keys(room,catalogue),arrays:Pair[][]=[];
    let complete=(!this.readCalibration||this.models.has(sid)&&!!model)&&(!this.readCatalogue||!!catalogue);
    for(const key of keys){const entry=this.entries.get(`${sid}/${key}`);if(entry&&entry.expires>this.now())arrays.push(entry.pairs);else complete=false;}
    const contextKey=referenceContextKey(room.state),extra=complete?this.resolvedReferences.get(contextKey):undefined;
    if(extra)arrays.unshift(extra);
    const pairs=this.compose(`${sid}/${keys.join(',')}/${extra?contextKey:''}`,arrays);
    return {...room,state:{...room.state,shrinkage:model,roleCatalogue:catalogue,referenceKey:extra?contextKey:undefined,
      statisticsLoading:!complete,suggestionsLoading:!!this.readReference&&!!model&&!!catalogue&&room.state.phase==='live'&&Object.values(room.state.picks).some(p=>p.length>0)&&!extra,
      dataset:{...dataset,pairs}}};
  }

  async hydrate(room: Room,onCore?:(room:Room)=>void): Promise<Room> {
    const dataset = room.state.dataset,epoch=this.epoch;
    if (!dataset.snapshotId) return room;
    if (!/^[a-f0-9]{64}$/.test(dataset.snapshotId)) throw Error('Invalid snapshot identity');
    let model=room.state.shrinkage;
    let catalogue=room.state.roleCatalogue;
    if(this.readCatalogue){
      const sid=dataset.snapshotId;
      if(!this.catalogues.has(sid)){
        const request=this.readCatalogue(sid).then(raw=>raw==null?undefined:validateCatalogue(raw,championIds)).catch(e=>{if(this.catalogues.get(sid)===request)this.catalogues.delete(sid);throw e;});
        this.catalogues.set(sid,request);while(this.catalogues.size>this.capacity)this.catalogues.delete(this.catalogues.keys().next().value!);
      }
      catalogue=await this.catalogues.get(sid)!;if(epoch===this.epoch){if(!catalogue)this.catalogues.delete(sid);else this.resolvedCatalogues.set(sid,catalogue);}
      while(this.resolvedCatalogues.size>this.capacity)this.resolvedCatalogues.delete(this.resolvedCatalogues.keys().next().value!);
    }
    if(this.readCalibration){
      const sid=dataset.snapshotId;
      if(!this.models.has(sid)){
        const request=this.readCalibration(sid).then(raw=>raw==null ? undefined : validateModel(raw)).catch(e=>{if(this.models.get(sid)===request)this.models.delete(sid);throw e;});
        this.models.set(sid,request);
        while(this.models.size>this.capacity)this.models.delete(this.models.keys().next().value!);
      }
      model=await this.models.get(sid)!;
      // A missing calibration may be installed later; never pin the absence.
      if(epoch===this.epoch){if(!model)this.models.delete(sid);else this.resolvedModels.set(sid,model);}
      while(this.resolvedModels.size>this.capacity)this.resolvedModels.delete(this.resolvedModels.keys().next().value!);
    }
    if(epoch!==this.epoch)return room;
    const context=Object.values(room.state.picks).flat(),referenceKey=referenceContextKey(room.state);
    let reference:Promise<Pair[]>|undefined;
    if(this.readReference&&model&&catalogue&&room.state.phase==='live'&&context.length){
      if(!this.references.has(referenceKey)){
        const eligible=new Set(catalogue.entries.filter(e=>e.lanePercent>=5).map(e=>`${e.championId}:${e.role}`));
        const others=new Set(context.map(p=>`${p.championId}:${p.role}`));
        const request=this.readReference(dataset.snapshotId,context).then(raw=>{
          if(!Array.isArray(raw)||raw.length>10000)throw Error('Invalid reference pairs');
          const pairs=importDataset(JSON.stringify({...dataset,pairs:raw}),'json',championIds).pairs;
          if(pairs.some(p=>!eligible.has(`${p.candidateChampionId}:${p.candidateRole}`)||!others.has(`${p.otherChampionId}:${p.otherRole}`)))throw Error('Unexpected reference pair');
          if(this.references.get(referenceKey)===request)this.resolvedReferences.set(referenceKey,pairs);
          return pairs;
        }).catch(e=>{if(this.references.get(referenceKey)===request)this.references.delete(referenceKey);throw e;});
        this.references.set(referenceKey,request);
        while(this.references.size>8){const oldest=this.references.keys().next().value!;this.references.delete(oldest);this.resolvedReferences.delete(oldest);}
      }
      reference=this.references.get(referenceKey)!;
    }
    // An optional reference outage must not disable the draft or its regular scores.
    const referenceResult=reference?.then(pairs=>({pairs,key:referenceKey})).catch(()=>undefined);
    const keys = this.keys(room,catalogue);
    const arrays=await this.fragments(dataset,keys);
    if(epoch!==this.epoch)return room;
    const assemble=(extra?:{pairs:Pair[];key:string}):Room=>({...room,state:{...room.state,
      referenceKey:extra?.key,shrinkage:model,roleCatalogue:catalogue,statisticsLoading:false,suggestionsLoading:!!reference&&!extra,
      dataset:{...dataset,pairs:this.compose(`${dataset.snapshotId}/${keys.join(',')}/${extra?.key??''}`,extra?[extra.pairs,...arrays]:arrays)}}});
    const cached=this.resolvedReferences.get(referenceKey);
    onCore?.(assemble(cached?{pairs:cached,key:referenceKey}:undefined));
    const extra=await referenceResult;
    if(epoch!==this.epoch)return room;
    const result=assemble(extra);result.state.suggestionsLoading=false;return result;
  }
}

export function persistedState(state: Room['state']): Room['state'] {
  const {shrinkage:_,roleCatalogue:__,referenceKey:___,statisticsLoading:____,suggestionsLoading:_____,...stored}=state;
  // Loaded pairs are local working data; never send them back in room edits.
  return state.dataset.snapshotId
    ? { ...stored, dataset: { ...state.dataset, pairs: [] } }
    : stored;
}

export function snapshotMetadata(raw: unknown): Dataset {
  const ds = raw as Dataset;
  if (!ds || !/^[a-f0-9]{64}$/.test(ds.snapshotId ?? '')) throw Error('Invalid snapshot metadata');
  importDataset(JSON.stringify({ ...ds, pairs: [] }), 'json', championIds);
  return { ...ds, pairs: [] };
}

// A response for an earlier click, room or daily snapshot must never replace the
// latest selection. Only its working statistics are adopted, never its state.
export function mergeRoomStatistics(current:Room|null,loaded:Room):Room|null {
 if(!current||current.id!==loaded.id||current.version!==loaded.version||current.state.dataset.snapshotId!==loaded.state.dataset.snapshotId)return current;
 if(current.state.dataset.pairs===loaded.state.dataset.pairs&&current.state.shrinkage===loaded.state.shrinkage&&current.state.roleCatalogue===loaded.state.roleCatalogue
  &&current.state.referenceKey===loaded.state.referenceKey&&current.state.statisticsLoading===loaded.state.statisticsLoading&&current.state.suggestionsLoading===loaded.state.suggestionsLoading)return current;
 return {...current,state:{...current.state,shrinkage:loaded.state.shrinkage,roleCatalogue:loaded.state.roleCatalogue,
  referenceKey:loaded.state.referenceKey,statisticsLoading:loaded.state.statisticsLoading,suggestionsLoading:loaded.state.suggestionsLoading,
  dataset:{...current.state.dataset,pairs:loaded.state.dataset.pairs}}};
}

export function acceptRoomUpdate(current:Room|null,next:Room|null):Room|null {
 if(current&&next?.id===current.id&&next.version<=current.version)return current;
 return next;
}
