import {champions} from '../data/provider';
import {AnalysisCorpus,NoLegalTeamsError,SamplingLimitError,prepareAnalysis,validateAnalysisInput,type RawShard} from './model';
import {Simulation} from './simulation';
import {AnalysisRowCache} from './cache';
import type {AnalysisWorkerMessage,AnalysisWorkerRequest,LoadingDiagnostics} from './protocol';
const scope=globalThis as unknown as {postMessage:(message:AnalysisWorkerMessage,transfer?:Transferable[])=>void;onmessage:((event:MessageEvent<AnalysisWorkerRequest>)=>void)|null};
const ids=champions.map(c=>c.id),cache=new AnalysisRowCache();let corpus:AnalysisCorpus|undefined,controller:AbortController|undefined,active=0;
const tick=()=>new Promise<void>(resolve=>setTimeout(resolve,0));
scope.onmessage=event=>{
 const message=event.data;
 if(message.type==='cancel'){if(active===message.id){controller?.abort();active=0;}return;}
 controller?.abort();controller=new AbortController();active=message.id;void run(message,controller.signal);
};
async function run(job:Extract<AnalysisWorkerRequest,{type:'run'}>,signal:AbortSignal){
 const start=performance.now(),send=(m:AnalysisWorkerMessage,transfer?:Transferable[])=>{if(active===job.id&&!signal.aborted)scope.postMessage(m,transfer);},check=()=>{if(signal.aborted||active!==job.id)throw new DOMException('Analysis cancelled','AbortError');};
 try{
  validateAnalysisInput(job.input,new Set(ids));
  if(!corpus||corpus.context.metadata.snapshotId!==job.context.metadata.snapshotId||corpus.context.model.k!==job.context.model.k)corpus=new AnalysisCorpus(ids,job.context);
  const data=corpus,sid=job.context.metadata.snapshotId!;if(!/^[a-f0-9]{64}$/.test(sid))throw Error('Invalid statistics snapshot');
  const keys=data.keys(job.input),loading:LoadingDiagnostics={memoryRows:keys.filter(k=>data.has(k)).length,diskRows:0,downloadedRows:0,downloadBytes:0,persistentCache:true};
  let remaining=keys.filter(k=>!data.has(k));send({type:'progress',id:job.id,phase:'loading',done:keys.length-remaining.length,total:keys.length});
  for(const row of await cache.read(sid,remaining,data.signature)){check();try{data.apply(row);loading.diskRows++;}catch{/* A stale/corrupt cached row is downloaded again. */}}
  remaining=keys.filter(k=>!data.has(k));let position=0;
  async function readBatches(){
   while(position<remaining.length){check();const batch=remaining.slice(position,position+20);position+=20;
    const url=new URL(job.connection.url+'/rest/v1/statistics_shards');url.searchParams.set('select','candidate_key,pairs');url.searchParams.set('snapshot_id','eq.'+sid);url.searchParams.set('candidate_key','in.('+batch.join(',')+')');
    const response=await fetch(url,{signal,headers:{apikey:job.connection.key,Authorization:'Bearer '+job.connection.token}});if(!response.ok)throw Error(`Analysis data download failed (${response.status}). Retry without changing the snapshot.`);
    const text=await response.text();check();loading.downloadBytes+=new TextEncoder().encode(text).length;
    const rows:RawShard[]=JSON.parse(text);if(!Array.isArray(rows))throw Error('Invalid analysis response');const found=new Map<string,RawShard>();for(const row of rows){if(!batch.includes(row.candidate_key)||found.has(row.candidate_key)||!Array.isArray(row.pairs))throw Error('Unexpected analysis fragment');found.set(row.candidate_key,row);}
    if(found.size<batch.length){
     // An absent exotic row is valid only while its published snapshot still exists.
     // In particular, a retained page must not turn a purged snapshot into zero data.
     const snapshotUrl=new URL(job.connection.url+'/rest/v1/statistics_snapshots');snapshotUrl.searchParams.set('select','id');snapshotUrl.searchParams.set('id','eq.'+sid);snapshotUrl.searchParams.set('ready','eq.true');
     const snapshotResponse=await fetch(snapshotUrl,{signal,headers:{apikey:job.connection.key,Authorization:'Bearer '+job.connection.token}});if(!snapshotResponse.ok)throw Error('Could not verify the analysis snapshot. Retry.');const snapshots=await snapshotResponse.json();check();
     if(!Array.isArray(snapshots)||snapshots.length!==1||snapshots[0]?.id!==sid)throw Error('This statistics snapshot is no longer available. Refresh the analysis data.');
    }
    const packed=batch.map(key=>data.pack(key,found.get(key)?.pairs??[]));for(const row of packed)data.apply(row);loading.downloadedRows+=batch.length;
    await cache.write(sid,packed);check();send({type:'progress',id:job.id,phase:'loading',done:keys.filter(k=>data.has(k)).length,total:keys.length});
   }
  }
  await Promise.all([readBatches(),readBatches()]);check();loading.persistentCache=cache.available;
  const loaded=performance.now();send({type:'progress',id:job.id,phase:'preparing',done:0,total:1});await tick();check();const prepared=prepareAnalysis(data,job.input),ready=performance.now();
  const simulation=new Simulation(prepared,job.input.seed);while(!simulation.done){check();simulation.step();send({type:'progress',id:job.id,phase:'simulating',done:simulation.accepted,total:simulation.N});await tick();}
  check();const sampled=performance.now(),result=simulation.finish(),finished=performance.now();check();
  send({type:'result',id:job.id,result,loading,timings:{loadingMs:loaded-start,preparationMs:ready-loaded,simulationMs:sampled-ready,statisticsMs:finished-sampled,totalMs:finished-start}},[result.teams.buffer,result.scores.buffer]);
 }catch(error){if(signal.aborted||active!==job.id)return;controller?.abort();const message=error instanceof Error?error.message:'Analysis could not be completed. Retry.';scope.postMessage({type:'error',id:job.id,message,kind:error instanceof NoLegalTeamsError?'population':error instanceof SamplingLimitError?'sampling':'data'});}
}
