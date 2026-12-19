import {copyDraftState} from './stateCopy';
import {ROLES,type Role,type State,type Team} from './types';
import {automaticPool} from './automaticCandidates';
import {canPick,finishChoice,isRankedEnemy} from './progression';
import {place,record} from './state';
import {canSelectPick} from './pickPermissions';
import {unavailable} from './scoring';

export function rolePool(s:State,team:Team,role:Role):string[]{
 if(isRankedEnemy(s,team))return s.phase==='live'?s.rankedEnemyPools?.[role]??[]:[];
 if(s.lineups?.[team]?.[role])return s.rolePools?.[team]?.[role]??[];
 return (team==='ally'?s.players.find(p=>p.role===role)?.pool:undefined)??s.rolePools?.[team]?.[role]??[];
}
export function setRolePool(s:State,team:Team,role:Role,pool:string[]):State{
 validatePool(pool);const next=copyDraftState(s),owner=team==='ally'&&!s.lineups?.[team]?.[role]?next.players.find(p=>p.role===role):undefined;
 if(isRankedEnemy(s,team)&&s.phase==='live'){
  next.rankedEnemyPools??={};
  next.rankedEnemyPools[role]=[...pool];
 }else if(owner)owner.pool=[...pool];
 else {next.rolePools??={};next.rolePools[team]??={};next.rolePools[team]![role]=[...pool];}
 return next;
}
export function validatePool(pool:unknown,ids?:Set<string>):asserts pool is string[]{
 if(!Array.isArray(pool)||pool.length>500||pool.some(c=>typeof c!=='string'||!/^\d{1,5}$/.test(c)||(ids&&!ids.has(c)))||new Set(pool).size!==pool.length)throw Error('Invalid candidate pool');
}
// Only a deliberate new addition can select a pick. Lobby preparation, other
// owners' seats, unavailable champions and locked turns remain pool-only edits.
export function addRoleCandidate(s:State,team:Team,role:Role,id:string,actor:string,host:boolean):State{
 const pool=rolePool(s,team,role);
 if(pool.includes(id))return s;
 const next=setRolePool(s,team,role,[...pool,id]),selected=s.picks[team].find(p=>p.role===role);
 if(s.phase!=='live'||!canSelectPick(s,actor,host,team,role)||!canPick(s,team,selected?.championId)||unavailable(s).has(id))return next;
 return finishChoice(place(next,team,role,id));
}
export function reconcileRolePools(before:State,next:State):State{
 const s=copyDraftState(next);
 if(s.rolePools===undefined&&before.rolePools)s.rolePools=structuredClone(before.rolePools);
 // Clear a vacated seat. Personal pools belong to their owners, not the abandoned role.
 for(const p of before.players)if(p.role&&!s.lineups?.ally?.[p.role]&&!s.players.some(n=>n.role===p.role)){
  s.rolePools??={};s.rolePools.ally??={};s.rolePools.ally[p.role]=[];
 }
 for(const p of s.players)if(p.role&&!s.lineups?.ally?.[p.role]&&s.rolePools?.ally)delete s.rolePools.ally[p.role];
 return s;
}
export function toggleRoleCandidate(s:State,team:Team,role:Role,id:string,showBestFits=true):State{
 const selected=s.picks[team].find(p=>p.role===role);
 if(!canPick(s,team,selected?.championId))throw Error('This pick is locked or belongs to another draft step');
 if(selected?.championId===id){const next=copyDraftState(s);next.picks[team]=next.picks[team].filter(p=>p.role!==role);return record(next,`Cleared pick for ${role}`);}
 if(!automaticPool(s,team,role,showBestFits).includes(id))throw Error('Champion is not a candidate for this role');
 return finishChoice(place(s,team,role,id));
}
export function rolePoolEntries(s:State){
 return (['ally','enemy'] as Team[]).flatMap(team=>ROLES.map(role=>({team,role,pool:rolePool(s,team,role)})));
}
