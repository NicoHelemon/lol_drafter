import {ROLES,type Role,type Pick,type Pair,type Dataset,type RoleCatalogue,type ShrinkageModel} from '../domain/types';
import {adjustedDelta} from '../domain/shrinkage';
import {consolidateAdjustedDirections} from '../domain/interactions';

export const ANALYSIS_MIN_GAMES=5000;
export const ANALYSIS_SAMPLES=100000;
export interface AnalysisContext {metadata:Dataset;catalogue:RoleCatalogue;model:ShrinkageModel}
export type EnemyRolePopulation={kind:'general'}|{kind:'pool';champions:string[]}|{kind:'fixed';championId:string};
export interface AnalysisInput {picks:Pick[];bans:string[];seed:number;enemy?:Partial<Record<Role,EnemyRolePopulation>>}
export interface Coverage {missing:number;one:number;two:number;knownFraction:number;total:number}
export interface PackedRow {key:string;signature:string;with:Float64Array;vs:Float64Array;withKnown:Uint8Array;vsKnown:Uint8Array}
export interface CompactInteractions {with:Float64Array;vs:Float64Array;withMask:Uint8Array;vsMask:Uint8Array}
export interface AnalysisInteraction {value:number|null;directions:number}
export interface RawShard {candidate_key:string;pairs:Pair[]}
export class NoLegalTeamsError extends Error {}
export class SamplingLimitError extends Error {}

/** Values here are ALREADY adjusted; availability is stored independently of numeric zero. */
export class AnalysisCorpus {
 readonly ids:string[];readonly width:number;readonly signature:string;
 private indices:Map<string,number>;private values?:Record<Pair['relation'],Float64Array>;private known?:Record<Pair['relation'],Uint8Array>;private loaded=new Set<number>();private compact?:CompactInteractions;
 get isCompact(){return !!this.compact;}
 constructor(ids:string[],readonly context:AnalysisContext){
  this.ids=[...ids].sort((a,b)=>Number(a)-Number(b));this.indices=new Map(this.ids.map((id,i)=>[id,i]));this.width=ids.length*5;
  this.signature=JSON.stringify([1,this.ids,context.model.k]);

 }
 championIndex(id:string){const i=this.indices.get(id);if(i===undefined)throw Error('Unknown champion');return i;}
 keyIndex(id:string,role:Role){const r=ROLES.indexOf(role);if(r<0)throw Error('Invalid role');return r*this.ids.length+this.championIndex(id);}
 decode(key:string){const [id,role]=key.split(':');return this.keyIndex(id,role as Role);}
 has(key:string){const i=this.decode(key);return !!this.compact||this.loaded.has(i);}
 keys(input:AnalysisInput){return [...new Set([...this.context.catalogue.entries.filter(e=>e.games>=ANALYSIS_MIN_GAMES&&(!input.enemy?.[e.role]||input.enemy[e.role]?.kind==='general')).map(e=>`${e.championId}:${e.role}`),...input.picks.map(e=>`${e.championId}:${e.role}`),...ROLES.flatMap(role=>{const p=input.enemy?.[role];return !p||p.kind==='general'?[]:(p.kind==='fixed'?[p.championId]:p.champions).map(id=>`${id}:${role}`);})])];}
 pack(key:string,pairs:Pair[]):PackedRow {
  const rowIndex=this.decode(key),row:PackedRow={key,signature:this.signature,with:new Float64Array(this.width),vs:new Float64Array(this.width),withKnown:new Uint8Array(this.width),vsKnown:new Uint8Array(this.width)};
  const seen={with:new Set<number>(),vs:new Set<number>()};
  for(const p of pairs){
   if(!p||!['with','vs'].includes(p.relation)||`${p.candidateChampionId}:${p.candidateRole}`!==key||p.candidateChampionId===p.otherChampionId||p.relation==='with'&&p.candidateRole===p.otherRole||p.games!==undefined&&(!Number.isInteger(p.games)||p.games<0)||p.delta2!==null&&(typeof p.delta2!=='number'||!Number.isFinite(p.delta2)||Math.abs(p.delta2)>100))throw Error('Invalid analysis interaction data');
   const other=this.keyIndex(p.otherChampionId,p.otherRole);if(seen[p.relation].has(other))throw Error('Duplicate analysis interaction');seen[p.relation].add(other);
   const value=adjustedDelta(p,this.context.model);if(value!==null){row[p.relation][other]=value;row[p.relation==='with'?'withKnown':'vsKnown'][other]=1;}
  }
  if(rowIndex<0)throw Error('Invalid row');return row;
 }
 apply(row:PackedRow){
  if(row.signature!==this.signature||!(row.with instanceof Float64Array)||!(row.vs instanceof Float64Array)||!(row.withKnown instanceof Uint8Array)||!(row.vsKnown instanceof Uint8Array)||[row.with,row.vs,row.withKnown,row.vsKnown].some(a=>a.length!==this.width))throw Error('Incompatible cached analysis data');
  if(this.compact)throw Error('Cannot mix raw and compact analysis data');
  this.values??={with:new Float64Array(this.width*this.width),vs:new Float64Array(this.width*this.width)};this.known??={with:new Uint8Array(this.width*this.width),vs:new Uint8Array(this.width*this.width)};
  const i=this.decode(row.key);for(const relation of ['with','vs'] as const){const flags=row[relation==='with'?'withKnown':'vsKnown'];for(let j=0;j<this.width;j++)if(!Number.isFinite(row[relation][j])||Math.abs(row[relation][j])>100||flags[j]>1)throw Error('Corrupt cached analysis data');this.values[relation].set(row[relation],i*this.width);this.known[relation].set(flags,i*this.width);}this.loaded.add(i);
 }
 loadCompact(data:CompactInteractions){
  const n=this.width*(this.width-1)/2;
  if(!(data.with instanceof Float64Array)||!(data.vs instanceof Float64Array)||!(data.withMask instanceof Uint8Array)||!(data.vsMask instanceof Uint8Array)||[data.with,data.vs,data.withMask,data.vsMask].some(a=>a.length!==n))throw Error('Invalid compact analysis dimensions');
  for(const rel of ['with','vs'] as const){const mask=data[rel==='with'?'withMask':'vsMask'];for(let i=0;i<n;i++)if(!Number.isFinite(data[rel][i])||Math.abs(data[rel][i])>100||mask[i]>3||mask[i]===0&&data[rel][i]!==0)throw Error('Invalid compact interaction');}
  this.compact=data;this.values=undefined;this.known=undefined;this.loaded.clear();
 }
 interaction(a:number,b:number,relation:Pair['relation']):AnalysisInteraction{
  if(this.compact){if(a===b)return {value:null,directions:0};const lo=Math.min(a,b),hi=Math.max(a,b),i=lo*(2*this.width-lo-1)/2+hi-lo-1,mask=this.compact[relation==='with'?'withMask':'vsMask'][i];return {value:mask?(relation==='vs'&&a>b?-this.compact[relation][i]:this.compact[relation][i]):null,directions:(mask&1)+((mask>>>1)&1)};}
  if(!this.loaded.has(a)||!this.loaded.has(b))throw Error('Interaction data has not finished loading');
  const ab=a*this.width+b,ba=b*this.width+a;
  return consolidateAdjustedDirections(this.known![relation][ab]?this.values![relation][ab]:null,this.known![relation][ba]?this.values![relation][ba]:null,relation);
 }
}
export interface PoolChoice {champion:number;key:number;weight:number}
export function hasLegalTeam(pools:PoolChoice[][]){
 const owners=new Map<number,number>();
 function match(role:number,seen:Set<number>):boolean {for(const p of pools[role]){if(p.weight<=0||seen.has(p.champion))continue;seen.add(p.champion);const owner=owners.get(p.champion);if(owner===undefined||match(owner,seen)){owners.set(p.champion,role);return true;}}return false;}
 return (pools.length===5||pools.length===10)&&pools.every((_,r)=>match(r,new Set()));
}
export function validateAnalysisInput(input:AnalysisInput,ids:Set<string>){
 if(input.picks.length!==5||new Set(input.picks.map(p=>p.role)).size!==5||input.picks.some(p=>!ROLES.includes(p.role)||!ids.has(p.championId))||new Set(input.picks.map(p=>p.championId)).size!==5)throw Error('Choose five different allies, one per role');
 if(input.bans.length>10||new Set(input.bans).size!==input.bans.length||input.bans.some(id=>!ids.has(id)||input.picks.some(p=>p.championId===id)))throw Error('Choose up to ten different bans, separate from your allies');
 for(const role of ROLES){const p=input.enemy?.[role];if(!p)continue;if(!['general','pool','fixed'].includes(p.kind))throw Error('Invalid enemy population');const choices=p.kind==='pool'?p.champions:p.kind==='fixed'?[p.championId]:[];if(!Array.isArray(choices)||new Set(choices).size!==choices.length||choices.some(id=>!ids.has(id)))throw Error('Invalid enemy champion pool');}
 if(!Number.isInteger(input.seed)||input.seed<0||input.seed>0xffffffff)throw Error('Use a whole seed between 0 and 4294967295');
}
export interface PreparedAnalysis {
 ids:string[];pools:PoolChoice[][];cdf:Float64Array[];ally:number;allyCoverage:Uint8Array;
 cross:Float64Array[];crossCoverage:Uint8Array[];
 synergies:{r:number;s:number;width:number;values:Float64Array;directions:Uint8Array}[];
 population:{role:Role;observed:number;eligible:number;available:number;retainedFraction:number;source?:EnemyRolePopulation['kind']}[];
}
export function prepareRolePopulation(corpus:AnalysisCorpus,blocked:Set<string>,sources:AnalysisInput['enemy'],side:'ally'|'enemy'){
 const context=corpus.context;
 const population:PreparedAnalysis['population']=ROLES.map(role=>{const all=context.catalogue.entries.filter(e=>e.role===role),eligible=all.filter(e=>e.games>=ANALYSIS_MIN_GAMES),total=all.reduce((s,e)=>s+e.games,0);return {role,observed:all.length,eligible:eligible.length,available:eligible.filter(e=>!blocked.has(e.championId)).length,retainedFraction:total?eligible.reduce((s,e)=>s+e.games,0)/total:0};});
 const pools=ROLES.map((role,r)=>{const source=sources?.[role];
  if(!source||source.kind==='general')return context.catalogue.entries.filter(e=>e.role===role&&e.games>=ANALYSIS_MIN_GAMES&&!blocked.has(e.championId)).sort((a,b)=>Number(a.championId)-Number(b.championId)).map(e=>({champion:corpus.championIndex(e.championId),key:corpus.keyIndex(e.championId,role),weight:e.games}));
  const choices=source.kind==='fixed'?[source.championId]:source.champions,available=choices.filter(id=>!blocked.has(id)).sort((a,b)=>Number(a)-Number(b));
  population[r]={role,source:source.kind,observed:choices.length,eligible:choices.length,available:available.length,retainedFraction:1};
  return available.map(id=>({champion:corpus.championIndex(id),key:corpus.keyIndex(id,role),weight:1}));
 });
 if(!hasLegalTeam(pools))throw new NoLegalTeamsError(`No legal ${side} team remains. Check the allies, bans and role population.`);
 const cdf=pools.map(pool=>{const total=pool.reduce((s,p)=>s+p.weight,0);let n=0;const c=Float64Array.from(pool,p=>n+=p.weight/total);c[c.length-1]=1;return c;});
 return {pools,cdf,population};
}
export function prepareEnemyPopulation(corpus:AnalysisCorpus,blocked:Set<string>,enemy:AnalysisInput['enemy']){
 return prepareRolePopulation(corpus,blocked,enemy,'enemy');
}
export function prepareAnalysis(corpus:AnalysisCorpus,input:AnalysisInput):PreparedAnalysis {
 validateAnalysisInput(input,new Set(corpus.ids));const blocked=new Set([...input.picks.map(p=>p.championId),...input.bans]);
 const {pools,cdf,population}=prepareEnemyPopulation(corpus,blocked,input.enemy);
 const allies=ROLES.map(role=>{const p=input.picks.find(p=>p.role===role)!;return corpus.keyIndex(p.championId,p.role);}),allyCoverage=new Uint8Array(3);let ally=0;
 for(let i=0;i<5;i++)for(let j=i+1;j<5;j++){const x=corpus.interaction(allies[i],allies[j],'with');ally+=x.value??0;allyCoverage[x.directions]++;}
 const crossCoverage:Uint8Array[]=[];
 const cross=pools.map(ps=>{const counts=new Uint8Array(ps.length*3);crossCoverage.push(counts);return Float64Array.from(ps,(p,i)=>{let sum=0;for(const a of allies){const x=corpus.interaction(a,p.key,'vs');sum+=x.value??0;counts[i*3+x.directions]++;}return sum;});});
 const synergies:PreparedAnalysis['synergies']=[];
 for(let r=0;r<5;r++)for(let s=r+1;s<5;s++){
  const width=pools[s].length,values=new Float64Array(pools[r].length*width),directions=new Uint8Array(values.length);
  for(let i=0;i<pools[r].length;i++)for(let j=0;j<width;j++){if(pools[r][i].champion===pools[s][j].champion)continue;const x=corpus.interaction(pools[r][i].key,pools[s][j].key,'with'),k=i*width+j;values[k]=x.value??0;directions[k]=x.directions;}
  synergies.push({r,s,width,values,directions});
 }
 return {ids:corpus.ids,pools,cdf,ally,allyCoverage,cross,crossCoverage,synergies,population};
}
