import {ROLES,type Role,type Team,type State,type ScoutPlayer,type ScoutTeam} from './types';
import {copyDraftState} from './stateCopy';
export const RANKS=[...['Iron','Bronze','Silver','Gold','Platinum','Emerald','Diamond'].flatMap(t=>['IV','III','II','I'].map(d=>`${t} ${d}`)),'Master','Grandmaster','Challenger'];
export const emptyRolePools=():Record<Role,string[]>=>({Top:[],Jungle:[],Mid:[],ADC:[],Support:[]});
export function validateRoster(roster:Record<Role,string>,players:ScoutPlayer[]){
 if(ROLES.some(r=>!roster[r]||!players.some(p=>p.id===roster[r]))||new Set(Object.values(roster)).size!==5)throw Error('Choose five different players, one for each role');
}
export function importProfiles(state:State,team:Team,players:Partial<Record<Role,ScoutPlayer|null>>,source?:ScoutTeam):State{
 if(state.phase!=='setup')throw Error('Import profiles in the lobby');
 if(team==='enemy'&&state.draftMode==='ranked')throw Error('Enemy profiles are available in the tournament lobby');
 const next=copyDraftState(state);next.lineups??={};next.lineups[team]??={};next.rolePools??={};next.rolePools[team]??={};
 for(const role of ROLES){
  if(!(role in players))continue;const p=players[role];
  if(p){if(team==='ally')for(const member of next.players)if(member.role===role){member.role=null;member.pool=[];}const {id,name,main_role,rank}=p;next.lineups[team]![role]={id,name,main_role,rank};next.rolePools[team]![role]=[...p.role_pools[role]];}
  else {delete next.lineups[team]![role];next.rolePools[team]![role]=[];}
 }
 next.lineupTeams??={};if(source)next.lineupTeams[team]={id:source.id,name:source.name};else delete next.lineupTeams[team];
 return next;
}

/** A real participant taking a virtual seat replaces its snapshot and team label. */
export function claimImportedSeats(before:State,next:State):State{
 for(const member of next.players){
  if(!member.role||member.role===before.players.find(p=>p.id===member.id)?.role||!next.lineups?.ally?.[member.role])continue;
  delete next.lineups.ally[member.role];
  if(next.lineupTeams)delete next.lineupTeams.ally;
 }
 return next;
}
