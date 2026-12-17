import CompositionRecommendations from '../components/CompositionRecommendations';
import {searchInput,searchKey,searchBound,validateSearchInput,type CompositionRecommendation} from '../analysis/search';
import {useEffect,useMemo,useRef,useState} from 'react';
import {ROLES,type Role} from '../domain/types';
import {championIds} from '../data/provider';
import {names,Portrait,Search} from '../components/Champions';
import AnalysisTeamEditor from '../components/AnalysisTeamEditor';
import {emptyAnalysisTeam,editAnalysisPool,seatPool,type AnalysisTeam} from '../analysis/teams';
import GuideLink from '../components/GuideLink';
import AnalysisHistogram from '../components/AnalysisHistogram';
import {scoreLabel} from '../domain/candidates';
import {errorMessage} from '../lib/errors';
import {analysisConnection,readAnalysisContext} from '../analysis/data';
import {ANALYSIS_MIN_GAMES,validateAnalysisInput,type AnalysisContext,type AnalysisInput} from '../analysis/model';
import type {AnalysisWorkerMessage,AnalysisWorkerRequest} from '../analysis/protocol';
import '../scouting.css';
import './analysis.css';

type ResultMessage=Extract<AnalysisWorkerMessage,{type:'result'}>;
type SearchMessage=Extract<AnalysisWorkerMessage,{type:'search-result'}>;
type Answer=ResultMessage&{key:string;picks:AnalysisInput['picks']};
const example=()=>Object.fromEntries(ROLES.map((r,i)=>[r,['58','64','103','202','89'][i]])) as Record<Role,string>;
const percent=(v:number)=>`${(v*100).toFixed(1)}%`;
export default function AnalysisPage(){
 const [context,setContext]=useState<AnalysisContext>(),[dataError,setDataError]=useState(''),[refresh,setRefresh]=useState(0),[dataLoading,setDataLoading]=useState(true);
 const [allies,setAllies]=useState<Partial<Record<Role,string>>>({}),[bans,setBans]=useState<string[]>([]),[seed,setSeed]=useState('20261216'),[picker,setPicker]=useState<Role|'ban'|null>(null);
 const [allyTeam,setAllyTeam]=useState(emptyAnalysisTeam),[enemyTeam,setEnemyTeam]=useState(emptyAnalysisTeam);
 const [working,setWorking]=useState(false),[progress,setProgress]=useState<Extract<AnalysisWorkerMessage,{type:'progress'}>>(),[error,setError]=useState(''),[answer,setAnswer]=useState<Answer>();
 const [ranking,setRanking]=useState<(SearchMessage&{key:string})>(),[view,setView]=useState<'ranking'|'detail'>('detail');
 const detailCache=useRef(new Map<string,Answer>());
 const worker=useRef<Worker|null>(null),serial=useRef(0),request=useRef<{id:number;key:string;kind:'run'|'search';picks?:AnalysisInput['picks'];cacheKey?:string}|undefined>(undefined),currentKeys=useRef({run:'',search:''});
 const pinnedSnapshot=useMemo(()=>new URLSearchParams(location.search).get('snapshot')??undefined,[]);
 const picks=ROLES.flatMap(role=>allies[role]?[{role,championId:allies[role]!}]:[]);
 const enemy:AnalysisInput['enemy']=Object.fromEntries(ROLES.map(role=>{const seat=enemyTeam.seats[role];return [role,seat.fixed!==undefined?{kind:'fixed',championId:seat.fixed}:seat.poolEnabled?{kind:'pool',champions:seatPool(seat,role)}:{kind:'general'}];}));
 const input:AnalysisInput={picks,bans,seed:Number(seed),enemy},key=JSON.stringify([context?.metadata.snapshotId,ROLES.map(r=>allies[r]),[...bans].sort(),seed,allyTeam,enemyTeam]);
 const search=searchInput(allyTeam,bans,enemy,Number(seed)),searchSignature=searchKey(context?.metadata.snapshotId,search),bound=searchBound(search);currentKeys.current={run:key,search:searchSignature};
 let searchValidation='';try{if(seed.trim()==='')throw Error('Choose a seed');validateSearchInput(search,championIds);}catch(e){searchValidation=errorMessage(e);}
 let validation='';try{if(seed.trim()==='')throw Error('Choose a seed');validateAnalysisInput(input,championIds);}catch(e){validation=errorMessage(e);}
 useEffect(()=>{document.title='Analyze composition · Draftroom';return()=>{worker.current?.terminate();};},[]);
 useEffect(()=>{
  const abort=new AbortController();setDataLoading(true);setContext(undefined);setDataError('');
  void readAnalysisContext(pinnedSnapshot,abort.signal).then(value=>{if(!abort.signal.aborted)setContext(value);}).catch(e=>{if(!abort.signal.aborted)setDataError(errorMessage(e));}).finally(()=>{if(!abort.signal.aborted)setDataLoading(false);});return()=>abort.abort();
 },[refresh,pinnedSnapshot]);
 useEffect(()=>{
  if(request.current?.kind==='run')cancel();setAnswer(undefined);setError('');
 },[key]);
 useEffect(()=>{if(request.current?.kind==='search')cancel();setRanking(undefined);detailCache.current.clear();},[searchSignature]);
 function cancel(){if(request.current)worker.current?.postMessage({type:'cancel',id:request.current.id} satisfies AnalysisWorkerRequest);request.current=undefined;setWorking(false);setProgress(undefined);}
 async function execute(kind:'run'|'search',row?:CompositionRecommendation){
  if(!context||working||(kind==='search'?searchValidation:!row&&validation))return;
  const cacheKey=row?searchSignature+'|'+row.id:undefined,cached=cacheKey?detailCache.current.get(cacheKey):undefined;
  if(cached){setAnswer({...cached,key});setView('detail');return;}
  const id=++serial.current,jobKey=kind==='search'?searchSignature:key,runInput=row?{...input,picks:row.picks}:input;
  request.current={id,key:jobKey,kind,picks:runInput.picks,cacheKey};setWorking(true);setError('');
  if(kind==='search'){setRanking(undefined);setView('ranking');}else {setAnswer(undefined);setView('detail');}
  setProgress({type:'progress',id,phase:'loading',done:0,total:1});
  try{
   const connection=await analysisConnection();if(request.current?.id!==id||currentKeys.current[kind]!==jobKey)return;
   if(!worker.current){worker.current=new Worker(new URL('../analysis/analysis.worker.ts',import.meta.url),{type:'module'});
    worker.current.onmessage=(event:MessageEvent<AnalysisWorkerMessage>)=>{
     const m=event.data,job=request.current;if(!job||m.id!==job.id||job.key!==currentKeys.current[job.kind])return;
     if(m.type==='progress'){setProgress(m);return;}
     if(m.type==='result'){const answer={...m,key:job.key,picks:job.picks!};setAnswer(answer);if(job.cacheKey){detailCache.current.set(job.cacheKey,answer);if(detailCache.current.size>5)detailCache.current.delete(detailCache.current.keys().next().value!);}}
     else if(m.type==='search-result')setRanking({...m,key:job.key});else setError(m.message);
     request.current=undefined;setWorking(false);setProgress(undefined);
    };
    worker.current.onerror=()=>{setError('The analysis worker stopped. Please retry.');request.current=undefined;setWorking(false);setProgress(undefined);worker.current?.terminate();worker.current=null;};
   }
   worker.current.postMessage(kind==='search'?{type:'search',id,context,input:search,connection} satisfies AnalysisWorkerRequest:{type:'run',id,context,input:runInput,connection} satisfies AnalysisWorkerRequest);
  }catch(e){if(request.current?.id===id&&currentKeys.current[kind]===jobKey){request.current=undefined;setError(errorMessage(e));setWorking(false);setProgress(undefined);}}
 }
 function chooseAlly(role:Role,id?:string){
  if(id===undefined){setPicker(role);return;}
  setAllies(s=>({...s,[role]:id||undefined}));
  setAllyTeam(previous=>{let next:AnalysisTeam=structuredClone(previous);const seat=next.seats[role];if(seat.fixed!==undefined)seat.fixed=id||undefined;if(id&&!seatPool(seat,role).includes(id))next=editAnalysisPool(next,role,[...seatPool(seat,role),id]);return next;});
 }
 const result=answer?.key===key?answer:undefined;
 const blocked=new Set([...Object.values(allies).filter((v):v is string=>!!v),...bans]);
 return <div className="analysis-page">
  <header className="analysis-header"><a className="brand" href="/">◈ <span>DRAFT<span className="gold">ROOM</span></span></a><GuideLink/></header>
  <main className="analysis-main">
   <div className="title-row"><div><div className="eyebrow">Analysis</div><h1>Analyze composition</h1></div><a className="analysis-back" href="/">← Home</a></div>
   <p className="analysis-intro">Analyze a selected team, or find compositions from your allied pools. Configure enemy pools or use the general population.</p>
   <div className="analysis-data">{dataLoading?<span role="status">Loading the published dataset…</span>:context?<><span>{context.metadata.tier}{context.metadata.context?.region&&<> · {context.metadata.context.region}</>} · {context.catalogue.context.windowDays} days · Data collected {new Date(context.metadata.importedAt).toLocaleString('en-GB',{timeZone:'Europe/Zurich'})} · Zurich time</span><button className="small-button" onClick={()=>setRefresh(n=>n+1)}>{pinnedSnapshot?'Reload snapshot':'Refresh data'}</button></>:<span role="alert">{dataError} <button onClick={()=>setRefresh(n=>n+1)}>Retry</button></span>}</div>
   <section className="card analysis-composition" aria-label="Ally composition">
    <div className="section-heading"><h2>Team configuration</h2><button className="small-button" title="Load five example allies and clear bans" onClick={()=>{setAllies(example());setAllyTeam(ROLES.reduce((team,role)=>editAnalysisPool(team,role,[example()[role]]),emptyAnalysisTeam()));setBans([]);}}>Use example composition</button></div>
    <AnalysisTeamEditor side="ally" team={allyTeam} onChange={setAllyTeam} selected={allies} onSelect={chooseAlly} catalogue={context?.catalogue} blocked={blocked}/>
    <AnalysisTeamEditor side="enemy" team={enemyTeam} onChange={setEnemyTeam} catalogue={context?.catalogue} blocked={blocked}/>
    <div className="analysis-bans"><b>Bans <small>{bans.length}/10 · optional</small></b><div>{bans.map(id=><div className="pool-tile" key={id}><Portrait id={id}/><button className="remove-champion" aria-label={`Unban ${names[id]}`} onClick={()=>setBans(s=>s.filter(c=>c!==id))}>×</button></div>)}{bans.length<10&&<button className="add-champion" aria-label="Add analysis ban" onClick={()=>setPicker('ban')}>+</button>}</div></div>
    <details className="analysis-settings"><summary>Simulation settings</summary><label>Seed<input aria-label="Simulation seed" type="number" min="0" max="4294967295" step="1" value={seed} onChange={e=>setSeed(e.target.value)}/></label><p>General-population enemy picks need at least {ANALYSIS_MIN_GAMES.toLocaleString('en-US')} games on their role. Their game counts determine sampling weights; there is no additional role-share or pickrate filter. Custom pools are uniform, with no popularity threshold. Fixed champions are singleton pools. Allies and bans are excluded from every enemy role. Duplicate champions are rejected. Small spaces are enumerated exactly; larger spaces use 100,000 accepted simulations.</p></details>
    <div className="analysis-run"><button className="primary" disabled={!context||!!validation||working||dataLoading} onClick={()=>void execute('run')}>Analyze composition</button><button className="primary" disabled={!context||!!searchValidation||working||dataLoading} title={searchValidation||'Search all legal combinations from the allied pools'} onClick={()=>void execute('search')}>Find best compositions</button>{working&&<button onClick={cancel}>Cancel</button>}{validation&&<small>{picks.length<5?'Individual analysis needs one selected champion per role.':validation}</small>}</div>
    <p className="analysis-search-size">{searchValidation?searchValidation:<>Up to {bound.toLocaleString('en-US')} allied combinations before champion uniqueness.{bound>20000&&' Large search: this may take tens of seconds. Lock picks or reduce pools to speed it up.'}</>}</p>
    {progress&&<div className="analysis-progress"><progress max={progress.total} value={progress.done}/><span role="status">{progress.phase==='loading'?'Loading analysis data…':progress.phase==='preparing'?'Preparing scores…':!['simulating'].includes(progress.phase)?`${({generating:'Generating compositions',exploring:'Exploring candidates',refining:'Refining shortlist',finalizing:'Evaluating finalists'} as Record<string,string>)[progress.phase]} · ${progress.done.toLocaleString('en-US')}/${progress.total.toLocaleString('en-US')}`:`Evaluating · ${progress.done.toLocaleString('en-US')}/${progress.total.toLocaleString('en-US')}`}</span></div>}
    {error&&<p className="account-error" role="alert">{error}</p>}
   </section>
   {ranking?.key===searchSignature&&<div hidden={view!=='ranking'}><CompositionRecommendations key={ranking.id} result={ranking.result} working={working} onAnalyze={row=>void execute('run',row)} onApply={row=>{setAllies(Object.fromEntries(row.picks.map(p=>[p.role,p.championId])));}}/></div>}
   {ranking?.key===searchSignature&&view==='detail'&&<button className="small-button analysis-return-results" onClick={()=>setView('ranking')}>← Back to recommendations</button>}
   {result&&view==='detail'&&<section className="card analysis-results" aria-label="Composition analysis results">
    <div className="section-heading"><h2>Draft advantage distribution</h2><small>{result.result.method==='exact'?'Exact distribution':'Monte Carlo'} · {result.result.N.toLocaleString('en-US')} {result.result.method==='exact'?'legal compositions':'scenarios'}{result.result.method!=='exact'&&<> · seed {result.result.seed}</>}</small></div>
    <div className="recommendation-picks analysis-detail-picks">{result.picks.map(p=><span key={p.role} title={`${p.role}: ${names[p.championId]}`}><Portrait id={p.championId}/><small>{names[p.championId]}</small></span>)}</div>
    <p className="analysis-interpretation">Positive values favor your allies. This is a draft index, not a win probability.</p>
    <div className="analysis-metrics">{[['Mean advantage',scoreLabel(result.result.mean)],['Standard deviation',result.result.standardDeviation.toFixed(2)],['Q10',scoreLabel(result.result.q10)],['Worst 10% average',scoreLabel(result.result.worst10Average)],['Median',scoreLabel(result.result.median)],['Q90',scoreLabel(result.result.q90)],['Favorable drafts',percent(result.result.favorable)]].map(([label,value])=><div key={label}><span>{label}</span><b>{value}</b></div>)}</div>
    <p className="analysis-balance">Favorable {percent(result.result.favorable)} · Exactly zero {percent(result.result.neutral)} · Unfavorable {percent(result.result.unfavorable)}</p>
    <AnalysisHistogram result={result.result}/>
    <p className="analysis-coverage" role="status">Interaction coverage: <b>{percent(result.result.coverage.overall.knownFraction)}</b> have at least one available direction · {result.result.coverage.overall.total.toFixed(0)} unique pairs per scenario.</p>
    <details className="analysis-diagnostics"><summary>Diagnostics</summary>
     <h3>Contributions to the mean</h3><div className="analysis-table-wrap"><table><thead><tr><th>Contribution</th><th>Draft-index points</th></tr></thead><tbody><tr><td>10 ally synergies · constant</td><td>{scoreLabel(result.result.contributions.allies)}</td></tr><tr><td>25 matchups · mean</td><td>{scoreLabel(result.result.contributions.matchups)}</td></tr><tr><td>10 enemy synergies · signed mean</td><td>{scoreLabel(result.result.contributions.enemies)}</td></tr><tr><td>Sum</td><td>{scoreLabel(result.result.contributions.sum)}</td></tr></tbody></table></div>
     <h3>Coverage · average pair counts per scenario</h3><div className="analysis-table-wrap"><table><thead><tr><th>Interactions</th><th>0 directions</th><th>1 direction</th><th>2 directions</th><th>Known</th></tr></thead><tbody>{(['allies','matchups','enemies','overall'] as const).map(k=><tr key={k}><td>{k}</td><td>{result.result.coverage[k].missing.toFixed(3)}</td><td>{result.result.coverage[k].one.toFixed(3)}</td><td>{result.result.coverage[k].two.toFixed(3)}</td><td>{percent(result.result.coverage[k].knownFraction)}</td></tr>)}</tbody></table></div><p>Unknown interactions contribute zero to the index. They remain distinct from observed neutral interactions.</p>
     <h3>Population · before and after exclusions</h3><div className="analysis-table-wrap"><table><thead><tr><th>Role</th><th>Source</th><th>Observed picks</th><th>Eligible / supplied</th><th>Available</th><th>Games retained by threshold</th></tr></thead><tbody>{result.result.population.map(p=><tr key={p.role}><td>{p.role==='ADC'?'Bottom':p.role}</td><td>{p.source==='pool'?'Uniform pool':p.source==='fixed'?'Fixed champion':'General population'}</td><td>{p.observed}</td><td>{p.eligible}</td><td>{p.available}</td><td>{p.source?'—':percent(p.retainedFraction)}</td></tr>)}</tbody></table></div>
     <h3>Performance and provenance</h3><dl className="analysis-performance">{Object.entries(result.timings).map(([name,value])=><div key={name}><dt>{name}</dt><dd>{(value/1000).toFixed(3)} s</dd></div>)}</dl>
     <p>Data path: {result.loading.source} · {result.loading.artifactRequests} compact-file requests · {(result.loading.artifactBytes/1e6).toFixed(2)} MB compressed file/manifest · {(result.loading.artifactDecodedBytes/1e6).toFixed(2)} MB decoded binary.{result.loading.artifactFallback&&<> Fallback: {result.loading.artifactFallback}.</>}</p><p>{result.loading.memoryRows} fragments reused in this tab · {result.loading.diskRows} from browser cache · {result.loading.downloadedRows} downloaded · {(result.loading.downloadBytes/1e6).toFixed(2)} MB decoded JSON. {result.loading.persistentCache?'Browser cache enabled.':'Persistent cache unavailable; this tab still reuses loaded data.'}</p><p>{result.result.method==='exact'?`${result.result.attempts.toLocaleString('en-US')} Cartesian combinations examined`:`${result.result.rejects.toLocaleString('en-US')} rejected draws`} · {result.result.method==='exact'?'legal probability mass':'acceptance'} {percent(result.result.acceptance)}. Snapshot <code>{context?.metadata.snapshotId}</code></p>
     <p>Variance {result.result.variance.toPrecision(8)} · shrinkage k {context?.model.k??'zero-signal calibration'} · one shared snapshot for role counts, calibration and interactions. Scores are kept before display rounding.</p>
    </details>
   </section>}
  </main>
  {picker&&<div className="modal-backdrop" onClick={()=>setPicker(null)}><section className="modal pool-picker analysis-picker" role="dialog" aria-modal="true" aria-label={picker==='ban'?'Choose analysis ban':'Choose ally champion'} onClick={e=>e.stopPropagation()} onKeyDown={e=>{if(e.key==='Escape'){e.stopPropagation();setPicker(null);}}}><div className="section-heading"><h2>{picker==='ban'?'Ban a champion':`Choose ${picker==='ADC'?'Bottom':picker}`}</h2><button aria-label="Close champion selector" onClick={()=>setPicker(null)}>×</button></div><Search key={picker} initialRole={picker==='ban'?null:picker} catalogue={context?.catalogue} blocked={blocked} onChoose={id=>{if(picker==='ban')setBans(s=>[...s,id]);else chooseAlly(picker,id);setPicker(null);}}/></section></div>}
 </div>;
}
