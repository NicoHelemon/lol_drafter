import {MIN_APPEARANCES} from '../analysis/enemies';
import EnemyPanels from '../components/EnemyDiagnostics';
import {configurationSpace,enemyPopulation,selectAnalysisComposition} from '../analysis/configuration';
import {MetricHelp,CoverageWarning} from '../components/AnalysisHelp';
import CompositionRecommendations from '../components/CompositionRecommendations';
import {anonymousAlly,searchInput,searchKey,type CompositionRecommendation} from '../analysis/search';
import {useEffect,useMemo,useRef,useState} from 'react';
import {ROLES} from '../domain/types';
import {championIds} from '../data/provider';
import {names,Portrait,Search} from '../components/Champions';
import AnalysisTeamEditor from '../components/AnalysisTeamEditor';
import {emptyAnalysisTeam,hasAnalysisTeam} from '../analysis/teams';
import GuideLink from '../components/GuideLink';
import AnalysisHistogram from '../components/AnalysisHistogram';
import {formatIndex as scoreLabel,selectionMessage} from '../analysis/presentation';
import {errorMessage} from '../lib/errors';
import {analysisConnection,readAnalysisContext} from '../analysis/data';
import {ANALYSIS_MIN_GAMES,type AnalysisContext,type AnalysisInput} from '../analysis/model';
import type {AnalysisWorkerMessage,AnalysisWorkerRequest} from '../analysis/protocol';
import '../scouting.css';
import './analysis.css';

type ResultMessage=Extract<AnalysisWorkerMessage,{type:'result'}>;
type SearchMessage=Extract<AnalysisWorkerMessage,{type:'search-result'}>;
type Job='run'|'search'|'pool';
type Detail=Pick<CompositionRecommendation,'id'|'picks'>;
type Answer=ResultMessage&{openBans?:boolean;detailId?:string;key:string;picks:AnalysisInput['picks']};
const percent=(v:number)=>`${(v*100).toFixed(1)}%`;
export default function AnalysisPage(){
 const [context,setContext]=useState<AnalysisContext>(),[dataError,setDataError]=useState(''),[refresh,setRefresh]=useState(0),[dataLoading,setDataLoading]=useState(true);
 const [bans,setBans]=useState<string[]>([]),[seed,setSeed]=useState('20261216'),[picker,setPicker]=useState<'ban'|null>(null);
 const [allyTeam,setAllyTeam]=useState(emptyAnalysisTeam),[enemyTeam,setEnemyTeam]=useState(emptyAnalysisTeam);
 const [working,setWorking]=useState(false),[progress,setProgress]=useState<Extract<AnalysisWorkerMessage,{type:'progress'}>>(),[error,setError]=useState(''),[answer,setAnswer]=useState<Answer>();
 const [ranking,setRanking]=useState<(SearchMessage&{key:string})>(),[view,setView]=useState<'ranking'|'detail'|'pool'>('detail');
 const [pool,setPool]=useState<Answer>(),[searched,setSearched]=useState(''),[searchError,setSearchError]=useState('');
 const refreshBan=useRef<{key:string;pool:boolean;row?:Detail}|undefined>(undefined);
 const detailCache=useRef(new Map<string,Answer>());
 const worker=useRef<Worker|null>(null),serial=useRef(0),request=useRef<{id:number;key:string;kind:Job;picks?:AnalysisInput['picks'];cacheKey?:string;openBans:boolean;detailId?:string}|undefined>(undefined),currentKeys=useRef('');
 const pinnedSnapshot=useMemo(()=>new URLSearchParams(location.search).get('snapshot')??undefined,[]);
 const enemy=enemyPopulation(enemyTeam),search=searchInput(allyTeam,bans,enemy,Number(seed));
 const searchSignature=searchKey(context?.metadata.snapshotId,search)+(seed.trim()===''?'|invalid-seed':''),key=searchSignature;
 const space=useMemo(()=>configurationSpace(search,context?.catalogue,championIds),[searchSignature,context]);
 const partial=ROLES.some(role=>anonymousAlly(search,role));
 const validation=seed.trim()===''?'Choose a seed.':space.kind==='incomplete'||space.kind==='incompatible'?space.message:'';
 const input:AnalysisInput={picks:space.kind==='unique'?space.picks:[],bans,seed:Number(seed),enemy};currentKeys.current=key;
 useEffect(()=>{document.title='Analyze composition | Draftroom';return()=>{worker.current?.terminate();};},[]);
 useEffect(()=>{
  const abort=new AbortController();setDataLoading(true);setContext(undefined);setDataError('');
  void readAnalysisContext(pinnedSnapshot,abort.signal).then(value=>{if(!abort.signal.aborted)setContext(value);}).catch(e=>{if(!abort.signal.aborted)setDataError(errorMessage(e));}).finally(()=>{if(!abort.signal.aborted)setDataLoading(false);});return()=>abort.abort();
 },[refresh,pinnedSnapshot]);
 function clearResults(){cancel();setSearched('');setPool(undefined);setAnswer(undefined);setRanking(undefined);setError('');detailCache.current.clear();setSearchError('');}
 function resetAll(){
  refreshBan.current=undefined;
  clearResults();
  setAllyTeam(emptyAnalysisTeam());setEnemyTeam(emptyAnalysisTeam());setBans([]);
 }
 useEffect(()=>{
  clearResults();
  const pending=refreshBan.current;
  refreshBan.current=undefined;
  if(pending?.key!==key)return;
  const joint=pending.pool&&space.kind!=='unique';
  if(joint&&!partial){setSearched(key);setView('pool');}
  void execute(joint?'pool':'run',pending.row,true);
 },[key]);
 function applyBan(source:Answer,id:string){
  if(working||source.key!==key||bans.length>=10||blocked.has(id))return;
  const next=[...bans,id];
  refreshBan.current={key:searchKey(context?.metadata.snapshotId,{...search,bans:next}),
   pool:!!source.result.allyTeams,row:source.detailId?{id:source.detailId,picks:source.picks}:undefined};
  setBans(next);
 }
 function cancel(){if(request.current)worker.current?.postMessage({type:'cancel',id:request.current.id} satisfies AnalysisWorkerRequest);request.current=undefined;setWorking(false);setProgress(undefined);}
 async function execute(kind:Job,row?:Detail,openBans=false){
  if(!context||working||(!row&&validation))return;
  if(kind==='run'&&!row&&space.kind!=='unique')return;
  if(kind==='search'&&space.kind!=='multiple')return;
  if(kind==='pool'&&space.kind!=='partial'&&space.kind!=='multiple')return;
  const cacheKey=row?searchSignature+'|'+row.id:undefined,cached=cacheKey?detailCache.current.get(cacheKey):undefined;
  if(cached){setAnswer({...cached,key,openBans});setView('detail');return;}
  const id=++serial.current,jobKey=kind==='search'?searchSignature:key,runInput=row?{...input,picks:row.picks}:input;
  request.current={id,key:jobKey,kind,picks:runInput.picks,cacheKey,openBans,detailId:row?.id};setWorking(true);setError('');
  if(kind==='pool'&&partial){setView('pool');setPool(undefined);}
  if(kind==='search'){setSearched(key);setSearchError('');setRanking(undefined);setView('ranking');}else if(kind==='run'){setAnswer(undefined);setView('detail');}
  setProgress({type:'progress',id,phase:'loading',done:0,total:1});
  try{
   const connection=await analysisConnection();if(request.current?.id!==id||currentKeys.current!==jobKey)return;
   if(!worker.current){worker.current=new Worker(new URL('../analysis/analysis.worker.ts',import.meta.url),{type:'module'});
    worker.current.onmessage=(event:MessageEvent<AnalysisWorkerMessage>)=>{
     const m=event.data,job=request.current;if(!job||m.id!==job.id||job.key!==currentKeys.current)return;
     if(m.type==='progress'){setProgress(m);return;}
     if(m.type==='result'&&job.kind==='pool')setPool({...m,key:job.key,openBans:job.openBans,picks:[]});
     else if(m.type==='result'){const answer={...m,key:job.key,openBans:job.openBans,detailId:job.detailId,picks:job.picks!};setAnswer(answer);if(job.cacheKey){detailCache.current.set(job.cacheKey,answer);if(detailCache.current.size>5)detailCache.current.delete(detailCache.current.keys().next().value!);}}
     else if(m.type==='search-result')setRanking({...m,key:job.key});else if(job.kind==='search')setSearchError(selectionMessage(m.message));else setError(selectionMessage(m.message));
     request.current=undefined;setWorking(false);setProgress(undefined);
    };
    worker.current.onerror=()=>{setError('The analysis worker stopped. Please retry.');request.current=undefined;setWorking(false);setProgress(undefined);worker.current?.terminate();worker.current=null;};
   }
   worker.current.postMessage(kind!=='run'?{type:kind,id,context,input:search,connection} satisfies AnalysisWorkerRequest:{type:'run',id,context,input:runInput,connection} satisfies AnalysisWorkerRequest);
  }catch(e){if(request.current?.id===id&&currentKeys.current===jobKey){request.current=undefined;setError(errorMessage(e));setWorking(false);setProgress(undefined);}}
 }
 const actions={applyBan,working,full:bans.length>=10};
 const result=answer?.key===key?answer:undefined;
 const blocked=new Set([...ROLES.flatMap(r=>[allyTeam.seats[r].fixed,enemyTeam.seats[r].fixed]).filter((v):v is string=>!!v),...bans]);
 return <div className="analysis-page">
  <header className="analysis-header"><a className="brand" href="/">◈ <span>DRAFT<span className="gold">ROOM</span></span></a><GuideLink/></header>
  <main className="analysis-main">
   <div className="title-row"><div><div className="eyebrow">Analysis</div><h1>Analyze composition</h1></div><a className="analysis-back" href="/">← Home</a></div>
   <p className="analysis-intro">Add candidates or leave roles empty to use Solo Queue picks. Select a champion to impose it.</p>
   <div className="analysis-data">{dataLoading?<span role="status">Loading the published dataset…</span>:context?<><span>{context.metadata.tier} ({context.metadata.context?.region&&<>{context.metadata.context.region}, </>}{context.catalogue.context.windowDays} days)</span><span>Data collected {new Date(context.metadata.importedAt).toLocaleString('en-GB',{timeZone:'Europe/Zurich'})} (Zurich time)</span><button className="small-button" onClick={()=>setRefresh(n=>n+1)}>{pinnedSnapshot?'Reload snapshot':'Refresh data'}</button></>:<span role="alert">{dataError} <button onClick={()=>setRefresh(n=>n+1)}>Retry</button></span>}</div>
   <section className="card analysis-composition" aria-label="Ally composition">
    <div className="section-heading"><h2>Team configuration</h2><button className="small-button" disabled={!hasAnalysisTeam(allyTeam)&&!hasAnalysisTeam(enemyTeam)&&!bans.length&&!working&&!result&&!pool&&!searched&&!error} onClick={resetAll}>Reset all</button></div>
    <AnalysisTeamEditor side="ally" team={allyTeam} onChange={setAllyTeam} catalogue={context?.catalogue} blocked={blocked}/>
    <AnalysisTeamEditor side="enemy" team={enemyTeam} onChange={setEnemyTeam} catalogue={context?.catalogue} blocked={blocked}/>
    <div className="analysis-bans"><b>Bans <small>({bans.length}/10)</small></b><div>{bans.map(id=><div className="pool-tile" key={id}><Portrait id={id}/><button className="remove-champion" aria-label={`Unban ${names[id]}`} onClick={()=>setBans(s=>s.filter(c=>c!==id))}>×</button></div>)}{bans.length<10&&<button className="add-champion" aria-label="Add analysis ban" onClick={()=>setPicker('ban')}>+</button>}</div></div>
    <details className="analysis-settings"><summary>Simulation settings</summary><label>Seed<input aria-label="Simulation seed" type="number" min="0" max="4294967295" step="1" value={seed} onChange={e=>setSeed(e.target.value)}/></label><p>General-population picks need at least {ANALYSIS_MIN_GAMES.toLocaleString('en-US')} games on their role. Their game counts determine sampling weights; there is no additional role-share or pickrate filter. Custom candidates start with equal chances. Actual pick frequencies may vary depending on champion availability. Fixed champions are singleton pools. Bans apply to both teams. All ten champions must be different. Small spaces are enumerated exactly; larger spaces use 100,000 accepted simulations.</p></details>
    <div className="analysis-run"><button className="primary" disabled={!context||!!validation||working||dataLoading} onClick={()=>void execute(partial?'pool':space.kind==='unique'?'run':'search')}>{partial?'Analyze pools':space.kind==='multiple'?'Find best compositions':'Analyze composition'}</button>{working&&<button onClick={cancel}>Cancel</button>}</div>
    {validation?<p className="analysis-search-size" role={space.kind==='incompatible'?'alert':'status'}>{validation}</p>:space.kind==='multiple'&&<p className="analysis-search-size">{space.exactCount!==undefined?`${space.exactCount.toLocaleString('en-US')} legal allied compositions.`:`Up to ${space.upperBound.toLocaleString('en-US')} allied compositions; shared champions can reduce this number.`}{space.upperBound>20000&&' Large search: select champions or reduce pools to speed it up.'}</p>}
    {progress&&<div className="analysis-progress"><progress max={progress.total} value={progress.done}/><span role="status">{progress.phase==='loading'?'Loading analysis data…':progress.phase==='preparing'?'Preparing scores…':!['simulating'].includes(progress.phase)?`${({generating:'Generating compositions',exploring:'Exploring candidates',refining:'Refining shortlist',finalizing:'Evaluating finalists'} as Record<string,string>)[progress.phase]} ${progress.done.toLocaleString('en-US')} of ${progress.total.toLocaleString('en-US')}`:`Evaluating ${progress.done.toLocaleString('en-US')} of ${progress.total.toLocaleString('en-US')}`}</span></div>}
    {error&&<p className="account-error" role="alert">{error}</p>}
   </section>
   {partial&&pool?.key===key&&<Distribution {...actions} result={pool} context={context}/>}
   {searched===key&&view!=='detail'&&<>
    <div role="tablist" aria-label="Search results" className="analysis-tabs">
     {(['ranking','pool'] as const).map(tab=><button key={tab} role="tab" id={tab+'-tab'} aria-controls={tab+'-panel'} aria-selected={view===tab}
      onKeyDown={e=>{if(['ArrowLeft','ArrowRight'].includes(e.key)){e.preventDefault();const target=document.getElementById(tab==='pool'?'ranking-tab':'pool-tab');target?.focus();target?.click();}}}
      onClick={()=>{setView(tab);setError('');if(tab==='pool'&&pool?.key!==key&&!working)void execute('pool');}}
      disabled={working&&request.current?.kind==='search'}>{tab==='ranking'?'Best compositions':'Pool analysis'}</button>)}
    </div>
    <p className="analysis-interpretation">{view==='ranking'?'Find the strongest compositions available from your champion pools.':'Explore how your champion pools perform across possible drafts.'}</p>
   </>}
   {searched===key&&<div role="tabpanel" id="pool-panel" aria-labelledby="pool-tab" hidden={view!=='pool'}>
    {pool?.key===key?<Distribution {...actions} result={pool} context={context}/>:working?<p role="status">Calculating pool distribution…</p>:<button className="small-button" onClick={()=>void execute('pool')}>Calculate pool analysis</button>}
   </div>}
   {searched===key&&<div role="tabpanel" id="ranking-panel" aria-labelledby="ranking-tab" hidden={view!=='ranking'}>
    {searchError&&<p role="alert" className="account-error">{searchError} You can still try Pool analysis.</p>}
    {!ranking&&!working&&!searchError&&<button className="small-button" onClick={()=>void execute('search')}>Refresh recommendations</button>}
    {ranking?.key===searchSignature&&<div hidden={view!=='ranking'}><CompositionRecommendations key={ranking.id} result={ranking.result} working={working} onViewDetails={row=>void execute('run',row)} onSelectComposition={row=>setAllyTeam(team=>selectAnalysisComposition(team,row.picks))}/></div>}
   </div>}
   {ranking?.key===searchSignature&&view==='detail'&&<button className="small-button analysis-return-results" onClick={()=>setView('ranking')}>← Back to recommendations</button>}
   {result?.detailId&&!ranking&&view==='detail'&&<p className="analysis-interpretation">Showing the same five allies after the ban. Your selections are unchanged. Previous recommendations have expired.{' '}
    {space.kind==='multiple'&&<button className="small-button" disabled={working} onClick={()=>void execute('search')}>Refresh recommendations</button>}</p>}
   {result&&view==='detail'&&<Distribution {...actions} result={result} context={context}/>}
  </main>
  {picker&&<div className="modal-backdrop" onClick={()=>setPicker(null)}><section className="modal pool-picker analysis-picker" role="dialog" aria-modal="true" aria-label="Choose analysis ban" onClick={e=>e.stopPropagation()} onKeyDown={e=>{if(e.key==='Escape'){e.stopPropagation();setPicker(null);}}}><div className="section-heading"><h2>Ban a champion</h2><button aria-label="Close champion selector" onClick={()=>setPicker(null)}>×</button></div><Search initialRole={null} catalogue={context?.catalogue} blocked={blocked} onChoose={id=>{setBans(s=>[...s,id]);setPicker(null);}}/></section></div>}
 </div>;
}

function Distribution({result,context,applyBan,working,full}:{applyBan:(source:Answer,id:string)=>void;working:boolean;full:boolean;result:Answer;context?:AnalysisContext}){
 const joint=!!result.result.allyTeams;
 return <section className="card analysis-results" aria-label={joint?'Pool analysis results':'Composition analysis results'}>
    <div className="section-heading"><h2>Draft advantage distribution</h2><CoverageWarning coverage={result.result.coverage.overall}/></div>
    {!joint&&<div className="recommendation-picks analysis-detail-picks">{result.picks.map(p=><span key={p.role} title={`${p.role}: ${names[p.championId]}`}><Portrait id={p.championId}/><small>{names[p.championId]}</small></span>)}</div>}
    <p className="analysis-interpretation">Positive values favor your allies. This is a draft index, not a win probability.</p>
    <div className="analysis-metrics">{[
     ['Mean advantage',scoreLabel(result.result.mean),'Expected draft-index advantage across the configured matchups.'],
     ['Standard deviation',result.result.standardDeviation.toFixed(3),joint?'Variation across both teams, not statistical uncertainty in Delta 2.':'How widely draft-index outcomes vary across enemy compositions.'],
     ['Central 80% interval',`[${scoreLabel(result.result.q10)}, ${scoreLabel(result.result.q90)}]`,'The 10th and 90th percentiles of draft outcomes, not a confidence interval for the mean. Discrete distributions can include more than 80% of the probability mass at these boundaries.'],
     ['Worst 10% average',scoreLabel(result.result.worst10Average),'Average advantage among the least favorable 10% of scenarios, including partial probability at the boundary.'],
     ['Favorable drafts',percent(result.result.favorable),'Share of scenarios with a positive draft index. This is not a probability of winning the game.'],
    ].map(([label,value,help])=><div key={label} className={label==='Central 80% interval'?'metric-interval':undefined}><span className="metric-label">{label}<MetricHelp text={help}/></span><b>{value}</b></div>)}</div>
    <AnalysisHistogram result={result.result}/>
    <EnemyPanels onBan={id=>applyBan(result,id)} full={full} working={working} openBans={result.openBans} key={result.id} data={result.enemies} result={result.result}/>
    <details className="analysis-diagnostics"><summary>Calculation details</summary>
     <p>{result.result.method==='exact'?'Exact distribution over':'Monte Carlo simulation with'} {result.result.N.toLocaleString('en-US')} {result.result.method==='exact'?(joint?'legal matchups':'legal enemy compositions'):'scenarios'} (seed {result.result.seed}).</p>
     <p>Pick impact compares the mean with a champion in a given role to the overall mean. Picks can affect which other champions are available. Guaranteed picks have zero impact and are excluded, as are impossible picks.</p>
     {result.result.method==='monte-carlo'&&<p>Pick rankings require at least {MIN_APPEARANCES} {result.result.symmetric?'weighted draws':'draws'} per champion and role. Ban suggestions require 100 enemy appearances and 100 remaining matchups. Both the enemy-only and combined gains must exceed 2.5 paired standard errors.</p>}
     {result.result.symmetric&&<p>Both teams have identical options and weights. Each matchup and its mirror share one weight. Pick counts and thresholds use half the appearances across both sides. The Worst matchups list shows only original matchups.</p>}
     {joint&&<p>Custom pools start with equal chances. Solo Queue picks are weighted by games on their role. All ten picks are conditioned jointly on bans and champion uniqueness. Each legal matchup retains its product weight before global normalization. {result.result.method==='monte-carlo'&&<>Accepted {percent(result.result.acceptance)} of proposals. {result.result.directDraws?result.result.directDraws.toLocaleString('en-US')+' draws used direct weighted matching after low acceptance.':''}</>}</p>}
     <div className="analysis-facts"><span>Q10 {scoreLabel(result.result.q10)}</span><span>Median {scoreLabel(result.result.median)}</span><span>Q90 {scoreLabel(result.result.q90)}</span></div><div className="analysis-facts"><span>Favorable {percent(result.result.favorable)}</span><span>Exactly zero {percent(result.result.neutral)}</span><span>Unfavorable {percent(result.result.unfavorable)}</span></div>
     <h3>Contributions to the mean</h3><div className="analysis-table-wrap"><table><thead><tr><th>Contribution</th><th>Draft-index points</th></tr></thead><tbody><tr><td>10 ally synergies ({joint?'mean':'constant'})</td><td>{scoreLabel(result.result.contributions.allies)}</td></tr><tr><td>25 matchups (mean)</td><td>{scoreLabel(result.result.contributions.matchups)}</td></tr><tr><td>10 enemy synergies (signed mean)</td><td>{scoreLabel(result.result.contributions.enemies)}</td></tr><tr><td>Sum</td><td>{scoreLabel(result.result.contributions.sum)}</td></tr></tbody></table></div>
     <h3>Average pair coverage per scenario</h3><div className="analysis-table-wrap"><table><thead><tr><th>Interactions</th><th>0 directions</th><th>1 direction</th><th>2 directions</th><th>Known</th></tr></thead><tbody>{(['allies','matchups','enemies','overall'] as const).map(k=><tr key={k}><td>{k}</td><td>{result.result.coverage[k].missing.toFixed(3)}</td><td>{result.result.coverage[k].one.toFixed(3)}</td><td>{result.result.coverage[k].two.toFixed(3)}</td><td>{percent(result.result.coverage[k].knownFraction)}</td></tr>)}</tbody></table></div><p>Unknown interactions contribute zero to the index. They remain distinct from observed neutral interactions.</p>
     <h3>{joint?'Role populations before enforcing champion uniqueness':'Population before and after exclusions'}</h3><div className="analysis-table-wrap"><table><thead><tr>{joint&&<th>Team</th>}<th>Role</th><th>Source</th><th>Observed picks</th><th>Eligible / supplied</th><th>Available</th><th>Games retained by threshold</th></tr></thead><tbody>{[...(result.result.allyPopulation??[]),...result.result.population].map((p,i)=><tr key={i}>{joint&&<td>{i<5?'Ally':'Enemy'}</td>}<td>{p.role==='ADC'?'Bottom':p.role}</td><td>{p.source==='pool'?'Uniform pool':p.source==='fixed'?'Fixed champion':'General population'}</td><td>{p.observed}</td><td>{p.eligible}</td><td>{p.available}</td><td>{p.source?'—':percent(p.retainedFraction)}</td></tr>)}</tbody></table></div>
     <h3>Performance and provenance</h3><dl className="analysis-performance">{Object.entries(result.timings).map(([name,value])=><div key={name}><dt>{name}</dt><dd>{(value/1000).toFixed(3)} s</dd></div>)}</dl>
     <p>Data path: {result.loading.source}. {result.loading.artifactRequests} compact-file requests, {(result.loading.artifactBytes/1e6).toFixed(2)} MB compressed file/manifest, {(result.loading.artifactDecodedBytes/1e6).toFixed(2)} MB decoded binary.{result.loading.artifactFallback&&<> Fallback: {result.loading.artifactFallback}.</>}</p><p>{result.loading.memoryRows} fragments reused in this tab, {result.loading.diskRows} from browser cache and {result.loading.downloadedRows} downloaded ({(result.loading.downloadBytes/1e6).toFixed(2)} MB decoded JSON). {result.loading.persistentCache?'Browser cache enabled.':'Persistent cache unavailable; this tab still reuses loaded data.'}</p><p>{result.result.method==='exact'?`${result.result.attempts.toLocaleString('en-US')} Cartesian combinations examined`:`${result.result.rejects.toLocaleString('en-US')} rejected draws`} with {result.result.method==='exact'?'legal probability mass':'acceptance'} {percent(result.result.acceptance)}. Snapshot <code>{context?.metadata.snapshotId}</code></p>
     <p>Variance {result.result.variance.toPrecision(8)}, shrinkage k = {context?.model.k??'zero-signal calibration'}. One snapshot supplies role counts, calibration and interactions. Scores are kept before display rounding.</p>
    </details>
   </section>;
}
