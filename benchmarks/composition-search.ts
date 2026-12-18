import {AnalysisCorpus,type AnalysisContext} from '../src/analysis/model';
import {decodeArtifact,type ArtifactDescriptor} from '../src/analysis/compact';
import {findBestCompositions,prepareSearchPopulation,type SearchInput} from '../src/analysis/search';
import {champions} from '../src/data/provider';
import {ExactAnalysis} from '../src/analysis/exact';
import {ROLES} from '../src/domain/types';
let data:AnalysisCorpus;
export async function setup(context:AnalysisContext,descriptor:ArtifactDescriptor,b64:string){data=new AnalysisCorpus(champions.map(c=>c.id),context);data.loadCompact(await decodeArtifact(Uint8Array.from(atob(b64),c=>c.charCodeAt(0)).buffer,descriptor,data));return data.context.metadata.snapshotId;}
function configuration(n:number,kind:string,seed:number){
 const pools=Object.fromEntries(ROLES.map(role=>[role,data.context.catalogue.entries.filter(e=>e.role===role&&e.games>=5000).sort((a,b)=>b.games-a.games||Number(a.championId)-Number(b.championId)).slice(0,n).map(e=>e.championId)])) as SearchInput['pools'];
 const input:SearchInput={pools,locks:{},bans:[],seed,enemy:kind==='scout-wide'?Object.fromEntries(ROLES.map(role=>[role,{kind:'pool',champions:data.context.catalogue.entries.filter(e=>e.role===role&&e.games>=5000).sort((a,b)=>b.games-a.games||Number(a.championId)-Number(b.championId)).slice(0,5).map(e=>e.championId)}])):kind==='scout'?{Top:{kind:'pool',champions:['86','122','777']},Jungle:{kind:'pool',champions:['64','234','59']},Mid:{kind:'pool',champions:['103','777','99']},ADC:{kind:'pool',champions:['202','222','51']},Support:{kind:'pool',champions:['412','99','89']}}:undefined};
 return input;
}
export async function bench(n:number,kind='general',seed=20261217){
 const input=configuration(n,kind,seed),selections:Record<string,string[]>={};
 const start=performance.now(),result=await findBestCompositions(data,input,{selection:(phase,rows)=>{selections[phase]=rows.map(ps=>ps.map(p=>p.championId).join(':'));}});return {n,kind,seed,snapshot:data.context.metadata.snapshotId,ms:performance.now()-start,input,result,selections};
}

/** Independent exhaustive weighted reference for the small scouting enemy support. */
export function reference(n:number,kind='scout'){
 const input=configuration(n,kind,20261217),start=performance.now(),p=prepareSearchPopulation(data,input),engine=new ExactAnalysis(p,input.seed);while(!engine.done)engine.step();const base=engine.finish(),keys:number[]=[],champion:number[]=[],pools=ROLES.map(role=>input.pools[role].map(id=>{const i=keys.length;keys.push(data.keyIndex(id,role));champion.push(data.championIndex(id));return i;})),N=base.N,F=new Float64Array(keys.length*N),hit=new Uint8Array(F.length),W=data.ids.length;
 for(let c=0;c<keys.length;c++)for(let j=0;j<N;j++)for(let r=0;r<5;r++){const enemy=base.teams[j*5+r];F[c*N+j]+=data.interaction(keys[c],r*W+enemy,'vs').value??0;if(champion[c]===enemy)hit[c*N+j]=1;}
 const rows:{id:string;mean:number}[]=[],chosen:number[]=[];
 function visit(role:number){if(role<5){for(const c of pools[role])if(!chosen.some(x=>champion[x]===champion[c])){chosen.push(c);visit(role+1);chosen.pop();}return;}
  let ally=0;for(let r=0;r<5;r++)for(let s=r+1;s<5;s++)ally+=data.interaction(keys[chosen[r]],keys[chosen[s]],'with').value??0;
  let sum=0,mass=0;for(let j=0;j<N;j++){if(chosen.some(c=>hit[c*N+j]))continue;let score=ally;for(const c of chosen)score+=F[c*N+j];score=score*2/45+base.scores[j];const w=base.weights![j];mass+=w;sum+=w*score;}
  if(mass)rows.push({id:chosen.map(c=>data.ids[champion[c]]).join(':'),mean:sum/mass});
 }
 visit(0);rows.sort((a,b)=>b.mean-a.mean||a.id.localeCompare(b.id));return {n,ms:performance.now()-start,N:base.N,count:rows.length,top:rows.slice(0,50)};
}
