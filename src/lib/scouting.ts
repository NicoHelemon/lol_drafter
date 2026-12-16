import {supabase,identity,saveRoom} from './rooms';
import {ROLES,type ScoutPlayer,type ScoutTeam,type Room,type Role,type Team} from '../domain/types';
import {emptyRolePools,importProfiles,validateRoster,RANKS} from '../domain/scouting';
import {validatePool} from '../domain/rolePools';
export interface ScoutLibrary {players:ScoutPlayer[];teams:ScoutTeam[]}
const localKey='draftroom-scout-library';
const playerFields=({id,name,main_role,rank,role_pools,version}:ScoutPlayer):ScoutPlayer=>({id,name,main_role,rank,role_pools,version});
const teamFields=({id,name,roster,version}:ScoutTeam):ScoutTeam=>({id,name,roster,version});
export async function readLibrary():Promise<ScoutLibrary>{
 if(!supabase){try{return JSON.parse(localStorage.getItem(localKey)??'{"players":[],"teams":[]}');}catch{return {players:[],teams:[]};}}
 const [players,teams]=await Promise.all([supabase.from('scout_players').select('id,name,main_role,rank,role_pools,version').order('name'),supabase.from('scout_teams').select('id,name,roster,version').order('name')]);
 if(players.error)throw players.error;if(teams.error)throw teams.error;return {players:(players.data??[]).map(playerFields),teams:(teams.data??[]).map(teamFields)};
}
function writeLocal(library:ScoutLibrary){localStorage.setItem(localKey,JSON.stringify(library));}
export async function saveScoutPlayer(player:ScoutPlayer):Promise<ScoutPlayer>{
 if(!player.name.trim()||player.name.trim().length>32||!ROLES.includes(player.main_role)||player.rank!==null&&!RANKS.includes(player.rank))throw Error('Choose a name, role and valid rank');
 for(const role of ROLES)validatePool(player.role_pools[role]);
 if(!supabase){const l=await readLibrary(),existing=l.players.find(p=>p.id===player.id);if(existing&&existing.version!==player.version)throw Error('Conflict: reload the library');const saved={...player,name:player.name.trim(),id:player.id||crypto.randomUUID(),role_pools:structuredClone(player.role_pools),version:player.version+1};l.players=l.players.filter(p=>p.id!==saved.id).concat(saved);writeLocal(l);return saved;}
 const {data,error}=await supabase.rpc('save_scout_player',{player_id:player.id||null,new_name:player.name.trim(),new_role:player.main_role,new_rank:player.rank,new_pools:player.role_pools,expected_version:player.version});if(error)throw error;return playerFields(data);
}
export async function saveScoutTeam(team:ScoutTeam):Promise<ScoutTeam>{
 if(!team.name.trim()||team.name.trim().length>32)throw Error('Choose a team name');
 if(!supabase){const l=await readLibrary();validateRoster(team.roster,l.players);const old=l.teams.find(t=>t.id===team.id);if(old&&old.version!==team.version)throw Error('Conflict: reload the library');const saved={...team,id:team.id||crypto.randomUUID(),name:team.name.trim(),version:team.version+1};l.teams=l.teams.filter(t=>t.id!==saved.id).concat(saved);writeLocal(l);return saved;}
 const {data,error}=await supabase.rpc('save_scout_team',{team_id:team.id||null,new_name:team.name.trim(),new_roster:team.roster,expected_version:team.version});if(error)throw error;return teamFields(data);
}
export async function deleteScoutEntry(entry:ScoutPlayer|ScoutTeam,kind:'player'|'team'){
 if(!supabase){const l=await readLibrary();if(kind==='player'&&l.teams.some(t=>Object.values(t.roster).includes(entry.id)))throw Error('Remove this player from their teams before deleting');if(kind==='player')l.players=l.players.filter(p=>p.id!==entry.id);else l.teams=l.teams.filter(t=>t.id!==entry.id);writeLocal(l);return;}
 const {error}=await supabase.rpc('delete_scout_entry',{entry_id:entry.id,entry_kind:kind,expected_version:entry.version});if(error)throw error;
}
export async function importScouting(room:Room,team:Team,role:Role|null,entry:ScoutPlayer|ScoutTeam|null):Promise<Room>{
 if(room.host_id!==await identity())throw Error('Only the host can import profiles');
 const isTeam=!!entry&&'roster' in entry;
 if(!supabase){const library=await readLibrary();return saveRoom(room,importProfiles(room.state,team,isTeam?Object.fromEntries(ROLES.map(r=>[r,library.players.find(p=>p.id===entry.roster[r])!])):{[role!]:entry as ScoutPlayer|null},isTeam?entry:undefined));}
 const {data,error}=await supabase.rpc('import_scouting',{room_id:room.id,target_team:team,target_role:role,player_id:entry&&!isTeam?entry.id:null,team_id:isTeam?entry.id:null,expected_version:room.version});if(error)throw error;return data;
}
export const newScoutPlayer=(role:Role='Top'):ScoutPlayer=>({id:'',name:'',main_role:role,rank:null,role_pools:emptyRolePools(),version:0});
export const newScoutTeam=():ScoutTeam=>({id:'',name:'',roster:Object.fromEntries(ROLES.map(r=>[r,''])) as Record<Role,string>,version:0});
