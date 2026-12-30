import {fixedMatchup} from './fixed';
import {preparePool,analyzePool} from './pool';
import {createAnalysisFinalizer} from './expectation';
import {type SearchResult,findBestCompositions,validatePoolInput,validateSearchInput,searchLoadingInput} from './search';
import {champions} from '../data/provider';
import {AnalysisCorpus,NoLegalTeamsError,SamplingLimitError,prepareAnalysis,validateAnalysisInput,type RawShard} from './model';
import {Simulation} from './simulation';
import {ExactAnalysis,combinationBound,EXACT_MAX_COMBINATIONS} from './exact';
import {ARTIFACT_BUCKET,validateDescriptor,decodeArtifact,canonical} from './compact';
import {AnalysisRowCache} from './cache';
import type {AnalysisWorkerMessage,AnalysisWorkerRequest,LoadingDiagnostics} from './protocol';
const scope=globalThis as unknown as {postMessage:(message:AnalysisWorkerMessage,transfer?:Transferable[])=>void;onmessage:((event:MessageEvent<AnalysisWorkerRequest>)=>void)|null};
const finalize=createAnalysisFinalizer();
const ids=champions.map(c=>c.id),cache=new AnalysisRowCache();let corpus:AnalysisCorpus|undefined,controller:AbortController|undefined,active=0;let compactAttempt:Record<string,number>={},contextFingerprint='';
const tick=()=>new Promise<void>(resolve=>setTimeout(resolve,0));
scope.onmessage=event=>{
 const message=event.data;
 if(message.type==='cancel'){if(active===message.id){controller?.abort();active=0;}return;}
 controller?.abort();controller=new AbortController();active=message.id;void run(message,controller.signal);
};
async function run(job:Exclude<AnalysisWorkerRequest,{type:'cancel'}>,signal:AbortSignal){
 const start=performance.now(),send=(m:AnalysisWorkerMessage,transfer?:Transferable[])=>{if(active===job.id&&!signal.aborted)scope.postMessage(m,transfer);},check=()=>{if(signal.aborted||active!==job.id)throw new DOMException('Analysis cancelled','AbortError');};
 try{
  if(job.type==='run')validateAnalysisInput(job.input,new Set(ids));else if(job.type==='search')validateSearchInput(job.input,new Set(ids));else validatePoolInput(job.input,new Set(ids));
  const fingerprint=canonical(job.context);if(!corpus||fingerprint!==contextFingerprint){corpus=new AnalysisCorpus(ids,job.context);contextFingerprint=fingerprint;}
  const data=corpus,sid=job.context.metadata.snapshotId!;if(!/^[a-f0-9]{64}$/.test(sid))throw Error('Invalid statistics snapshot');
  const keys=data.keys(job.type!=='run'?searchLoadingInput(job.input,data.context.catalogue):job.input),loading:LoadingDiagnostics={memoryRows:keys.filter(k=>data.has(k)).length,diskRows:0,downloadedRows:0,downloadBytes:0,persistentCache:true,source:data.isCompact?'compact-memory':'raw',artifactRequests:0,artifactBytes:0,artifactDecodedBytes:0};
  let remaining=keys.filter(k=>!data.has(k));send({type:'progress',id:job.id,phase:'loading',done:keys.length-remaining.length,total:keys.length});
  if(remaining.length){
   const disk=await cache.readArtifact(sid,data.signature);check();
   if(disk){try{const decoded=await decodeArtifact(disk.compressed,disk.descriptor,data,signal);check();data.loadCompact(decoded);loading.source='compact-cache';loading.diskRows=data.width;loading.artifactDecodedBytes=disk.descriptor.decodedBytes;}catch(e){check();await cache.removeArtifact(sid);}}
   if(!data.isCompact){for(const row of await cache.read(sid,remaining,data.signature)){check();try{data.apply(row);loading.diskRows++;}catch{/* Download a corrupt row again. */}}remaining=keys.filter(k=>!data.has(k));}
   if(remaining.length&&!data.isCompact&&Date.now()-(compactAttempt[sid]??0)>60000){
    compactAttempt={[sid]:Date.now()};const timeout=new AbortController(),onAbort=()=>timeout.abort(signal.reason);signal.addEventListener('abort',onAbort,{once:true});let timer=setTimeout(()=>timeout.abort(),5000);const combined=timeout.signal;
    try{
     const base=job.connection.url+'/storage/v1/object/public/'+ARTIFACT_BUCKET+'/'+sid+'/v1/';loading.artifactRequests++;
     const manifestResponse=await fetch(base+'manifest.json',{signal:combined});if(!manifestResponse.ok)throw Error(manifestResponse.status===404?'No compact file for this snapshot':'Compact manifest unavailable');
     const text=await manifestResponse.text();loading.artifactBytes+=new TextEncoder().encode(text).length;check();const descriptor=validateDescriptor(JSON.parse(text),data);clearTimeout(timer);timer=setTimeout(()=>timeout.abort(),60000);loading.artifactRequests++;
     const response=await fetch(base+descriptor.file,{signal:combined});if(!response.ok)throw Error('Compact file unavailable');const compressed=await response.arrayBuffer();loading.artifactBytes+=compressed.byteLength;
     const decoded=await decodeArtifact(compressed,descriptor,data,combined);check();data.loadCompact(decoded);loading.source='compact-network';loading.artifactDecodedBytes=descriptor.decodedBytes;await cache.writeArtifact({snapshot:sid,signature:data.signature,descriptor,compressed});check();
    }catch(e){check();loading.artifactFallback=timeout.signal.aborted?'Compact request timed out':e instanceof Error?e.message:'Compact file unavailable';}finally{clearTimeout(timer);signal.removeEventListener('abort',onAbort);}
   }
   remaining=keys.filter(k=>!data.has(k));
  }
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
  const loaded=performance.now();send({type:'progress',id:job.id,phase:'preparing',done:0,total:1});await tick();check();
  if(job.type==='search'){
   function publish(result:SearchResult){
    check();
    const finished=performance.now();
    send({type:'search-result',id:job.id,result,loading,timings:{loadingMs:loaded-start,preparationMs:0,simulationMs:finished-loaded,statisticsMs:0,totalMs:finished-start}});
   }
   publish(await findBestCompositions(data,job.input,{check,yield:tick,publish,progress:(phase,done,total)=>send({type:'progress',id:job.id,phase,done,total})}));
   return;
  }
  const checkpoint=async()=>{await tick();check();};
  async function evaluate(){
   if(job.type==='pool'){
    const prepared=preparePool(data,job.input),ready=performance.now();
    const result=await analyzePool(prepared,job.input.seed,async(done,total)=>{
     send({type:'progress',id:job.id,phase:'simulating',done,total});await checkpoint();
    });
    return {prepared,ready,result,sampled:performance.now()};
   }
   if(job.type!=='run')throw Error('Unexpected job');
   const prepared=prepareAnalysis(data,job.input),ready=performance.now();
   const simulation=combinationBound(prepared)<=EXACT_MAX_COMBINATIONS?new ExactAnalysis(prepared,job.input.seed):new Simulation(prepared,job.input.seed);
   while(!simulation.done){
    check();simulation.step();
    send({type:'progress',id:job.id,phase:'simulating',done:simulation.accepted,total:simulation instanceof ExactAnalysis?simulation.limit:simulation.N});
    await checkpoint();
   }
   const sampled=performance.now(),result=simulation.finish();
   return {prepared,ready,sampled,result};
  }
  const {prepared,ready,sampled,result:sample}=await evaluate();
  const {result,enemies}=await finalize(data,prepared,job.type==='run'?job.input.picks:[],sample,checkpoint);
  const finished=performance.now();check();
  send({type:'result',id:job.id,result,enemies,fixed:fixedMatchup(data,result,job.type==='run'?job.input.picks:[]),loading,timings:{loadingMs:loaded-start,preparationMs:ready-loaded,simulationMs:sampled-ready,statisticsMs:finished-sampled,totalMs:finished-start}},[result.teams.buffer,result.scores.buffer,...(result.allyTeams?[result.allyTeams.buffer]:[]),...(result.weights?[result.weights.buffer]:[])]);
 }catch(error){if(signal.aborted||active!==job.id)return;controller?.abort();const message=error instanceof Error?error.message:'Analysis could not be completed. Retry.';scope.postMessage({type:'error',id:job.id,message,kind:error instanceof NoLegalTeamsError?'population':error instanceof SamplingLimitError?'sampling':'data'});}
}
