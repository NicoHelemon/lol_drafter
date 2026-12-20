import {rosterSize,validateRoster} from '../domain/scouting';
import {ROLES,type Role,type LibraryPlayer,type ScoutTeam} from '../domain/types';

/** Identity and every secondary-role pool survive independently of the assigned seat. */
export interface AnalysisPlayer {
 identity:{id:string;name:string;mainRole:Role|null;rank?:string|null;version:number};
 importedPools:Record<Role,string[]>;
 pools:Record<Role,string[]>;
}
export interface AnalysisSeat {player?:AnalysisPlayer;manualPool:string[];poolEnabled:boolean;fixed?:string}
export interface AnalysisTeam {seats:Record<Role,AnalysisSeat>;source?:{id:string;name:string;version:number}}
export const emptyAnalysisTeam=():AnalysisTeam=>({seats:Object.fromEntries(ROLES.map(r=>[r,{manualPool:[] as string[],poolEnabled:false}])) as AnalysisTeam['seats']});
export const seatPool=(seat:AnalysisSeat,role:Role)=>seat.player?seat.player.pools[role]:seat.manualPool;
export function hasAnalysisTeam(team:AnalysisTeam){
 return !!team.source||ROLES.some(r=>{
  const seat=team.seats[r];
  return seat.fixed||seat.player||seat.manualPool.length;
 });
}
export function importAnalysisPlayer(team:AnalysisTeam,role:Role,player:LibraryPlayer):AnalysisTeam {
 const next=structuredClone(team);delete next.source;
 // A player is assigned once per side. Moving their seat retains local secondary-role edits.
 const previous=ROLES.find(r=>next.seats[r].player?.identity.id===player.id),existing=previous?next.seats[previous].player:undefined;
 if(previous&&previous!==role)next.seats[previous]={manualPool:[],poolEnabled:false};
 const pools=Object.fromEntries(ROLES.map(r=>[r,[...player.role_pools[r]]])) as Record<Role,string[]>;
 next.seats[role]={manualPool:[],poolEnabled:true,player:existing??{identity:{id:player.id,name:player.name,mainRole:player.main_role,rank:player.rank,version:player.version},importedPools:structuredClone(pools),pools}};
 return next;
}
export function importAnalysisTeam(source:ScoutTeam,players:LibraryPlayer[]):AnalysisTeam {
 validateRoster(source.roster,players);if(!rosterSize(source))throw Error('No players added yet');
 let team=emptyAnalysisTeam();for(const r of ROLES){if(source.roster[r]===null)continue;const p=players.find(p=>p.id===source.roster[r]);if(!p)throw Error('A team player is unavailable. Reload the library.');team=importAnalysisPlayer(team,r,p);}
 team.source={id:source.id,name:source.name,version:source.version};return team;
}
export function editAnalysisPool(team:AnalysisTeam,role:Role,pool:string[]):AnalysisTeam {
 const next=structuredClone(team),seat=next.seats[role];seat.poolEnabled=true;
 if(seat.player)seat.player.pools[role]=[...pool];else seat.manualPool=[...pool];return next;
}
export function removeAnalysisPlayer(team:AnalysisTeam,role:Role):AnalysisTeam {
 const next=structuredClone(team);delete next.source;next.seats[role]={manualPool:[],poolEnabled:false};return next;
}
