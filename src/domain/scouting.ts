import {ROLES,type Role,type Team,type State,type LibraryPlayer,type ScoutTeam} from './types';
import {copyDraftState} from './stateCopy';
export const RANKS=[...['Iron','Bronze','Silver','Gold','Platinum','Emerald','Diamond'].flatMap(t=>['IV','III','II','I'].map(d=>`${t} ${d}`)),'Master','Grandmaster','Challenger'];
export const emptyRolePools=():Record<Role,string[]>=>({Top:[],Jungle:[],Mid:[],ADC:[],Support:[]});
export const rosterSize=(team:ScoutTeam)=>ROLES.filter(r=>team.roster[r]!==null).length;
export function rosterError(roster:ScoutTeam['roster'],players:LibraryPlayer[]){
 if(!roster||Object.keys(roster).length!==5)return 'Provide all five roles';
 const used=new Set<string>();
 for(const role of ROLES){
  const id=roster[role];
  if(id===null)continue;
  if(!id||!players.some(p=>p.id===id))return 'A team player is unavailable. Reload the library.';
  if(used.has(id))return 'Choose different players for each position';
  used.add(id);
 }
}
export function validateRoster(roster:ScoutTeam['roster'],players:LibraryPlayer[]){
 const error=rosterError(roster,players);
 if(error)throw Error(error);
}
export function releasePlayer(team:ScoutTeam,id:string){
 if(!Object.values(team.roster).includes(id))return team;
 const roster={...team.roster};
 for(const role of ROLES)if(roster[role]===id)roster[role]=null;
 return {...team,roster,version:team.version+1};
}
export function importProfiles(state:State,team:Team,players:Partial<Record<Role,LibraryPlayer|null>>,source?:ScoutTeam):State{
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
