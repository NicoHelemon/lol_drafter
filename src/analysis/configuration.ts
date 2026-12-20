/** UI configuration adapters only. The statistical/search engines stay unchanged. */
import {ROLES,type Pick,type RoleCatalogue} from '../domain/types';
import {ANALYSIS_MIN_GAMES,type AnalysisInput} from './model';
import {selectionMessage} from './presentation';
import {anonymousAlly,searchPools,validatePoolInput,type SearchInput} from './search';
import {seatPool,type AnalysisTeam} from './teams';
export function enemyPopulation(team:AnalysisTeam):AnalysisInput['enemy']{
 return Object.fromEntries(ROLES.map(role=>{const seat=team.seats[role],pool=seatPool(seat,role);return [role,seat.fixed?{kind:'fixed',championId:seat.fixed}:pool.length===1?{kind:'fixed',championId:pool[0]}:pool.length||seat.player?{kind:'pool',champions:[...pool]}:{kind:'general'}];}));
}
export function clearAnalysisSelections(team:AnalysisTeam){const next=structuredClone(team);for(const r of ROLES)delete next.seats[r].fixed;return next;}
export function selectAnalysisComposition(team:AnalysisTeam,picks:Pick[]){const next=structuredClone(team);for(const p of picks)next.seats[p.role].fixed=p.championId;return next;}
export type ConfigurationSpace={kind:'partial';upperBound:number}|{kind:'incomplete'|'incompatible';message:string;upperBound:number}|{kind:'unique';picks:Pick[];upperBound:number;exactCount:1}|{kind:'multiple';variableRoles:number;upperBound:number;exactCount?:number};
/** A matching over both teams proves legality without enumerating compositions. */
function matching(lists:string[][],forbidden?:{role:number;id:string}):string[]|undefined {
 const owners=new Map<string,number>(),assigned:string[]=[];
 function augment(role:number,seen:Set<string>):boolean{for(const id of lists[role]){if(forbidden?.role===role&&forbidden.id===id||seen.has(id))continue;seen.add(id);const owner=owners.get(id);if(owner===undefined||augment(owner,seen)){owners.set(id,role);assigned[role]=id;return true;}}return false;}
 const order=lists.map((_,i)=>i).sort((a,b)=>lists[a].length-lists[b].length);
 if(order.every(r=>augment(r,new Set())))return assigned;
}
export function configurationSpace(input:SearchInput,catalogue:RoleCatalogue|undefined,ids:Set<string>):ConfigurationSpace{
 const missing=input.emptyProfiles??[];
 if(missing.length)return {kind:'incomplete',message:`Add candidates or remove the imported allied profile for ${missing.map(r=>r==='ADC'?'Bottom':r).join(', ')}.`,upperBound:0};
 for(const role of ROLES){const p=input.enemy?.[role];if(p?.kind==='pool'&&!p.champions.length)return {kind:'incomplete',message:`The imported ${role==='ADC'?'Bottom':role} enemy pool is empty. Add candidates or remove the profile to use the general population.`,upperBound:0};}
 const partial=ROLES.some(role=>anonymousAlly(input,role));
 const blocked=new Set(input.bans);
 const general=(role:typeof ROLES[number])=>catalogue?.entries.filter(e=>e.role===role&&e.games>=ANALYSIS_MIN_GAMES&&!blocked.has(e.championId)).map(e=>e.championId)??[];
 const pools=searchPools(input).map((p,r)=>anonymousAlly(input,ROLES[r])?general(ROLES[r]):p);
 const upperBound=pools.reduce((n,p)=>n*p.length,1);
 try{validatePoolInput(input,ids);}catch(e){return {kind:'incompatible',message:e instanceof Error?selectionMessage(e.message):'Incompatible selections and pools.',upperBound};}
 if(partial&&!catalogue)return {kind:'partial',upperBound};
 const enemy=ROLES.map(role=>{const p=input.enemy?.[role];return [...new Set(!p||p.kind==='general'?general(role):p.kind==='fixed'?[p.championId]:p.champions)].filter(id=>!blocked.has(id));});
 const lists=catalogue?[...pools,...enemy]:pools,first=matching(lists);
 if(!first)return {kind:'incompatible',message:'No legal composition. Selections, pools and bans cannot form teams with different champions.',upperBound};
 if(partial)return {kind:'partial',upperBound};
 // An alternative allied assignment must omit at least one of these five edges.
 const variableRoles=ROLES.filter((_,role)=>matching(lists,{role,id:first[role]})!==undefined).length;
 if(!variableRoles)return {kind:'unique',picks:ROLES.map((role,r)=>({role,championId:first[r]})),upperBound,exactCount:1};
 const allyIds=new Set(pools.flat()),alliesDisjoint=allyIds.size===pools.reduce((n,p)=>n+p.length,0),enemyGuaranteed=!catalogue||enemy.every(p=>p.length>=10)||enemy.every(p=>p.every(id=>!allyIds.has(id)));
 return {kind:'multiple',variableRoles,upperBound,exactCount:alliesDisjoint&&enemyGuaranteed?upperBound:undefined};
}
