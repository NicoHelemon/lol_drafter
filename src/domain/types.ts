export const ROLES = ['Top','Jungle','Mid','ADC','Support'] as const;
export type Role = typeof ROLES[number];
export type Team = 'ally'|'enemy';
export interface Champion {id:string; name:string; portrait:string}
export interface Pair {relation:'vs'|'with'; candidateChampionId:string; candidateRole:Role; otherChampionId:string; otherRole:Role; delta2:number|null; games?:number}
export interface ShrinkageModel {
 method:'normal-normal-v1'; k:number|null; priorVariance:number; noiseVariance:2500;
 fittedAt:string; reviewAfter:string; trainingSnapshotId:string; contextKey:string;
 observations:number; relationCounts:{vs:number;with:number};
}
export interface Dataset {id:string; patch:string; tier:string; source:string; importedAt:string; fictional:boolean; pairs:Pair[]; snapshotId?:string; context?:Record<string,string|number>}
export interface RolePopularity {championId:string;role:Role;lanePercent:number;pickPercent:number;games:number}
export interface RoleCatalogue {schemaVersion:1;capturedAt:string;source:string;context:Record<string,string|number>;entries:RolePopularity[];fictional?:boolean}
export interface Player {rank?:string; id:string; name:string; role:Role|null; pool:string[]}
export interface ScoutPlayer {kind?:"scout";id:string;name:string;main_role:Role;rank:string|null;role_pools:Record<Role,string[]>;version:number}
export interface ScoutTeam {id:string;name:string;roster:Record<Role,string|null>;version:number}
export type LinkedPlayer=Omit<ScoutPlayer,'kind'|'main_role'> & {kind:'linked';self:boolean;library_id:string;main_role:Role|null};
export type LibraryPlayer=ScoutPlayer|LinkedPlayer;
export type ImportedPlayer=Omit<LibraryPlayer,'kind'|'version'|'role_pools'>;
export interface Pick {championId:string; role:Role}
export type DraftMode='ranked'|'tournament';
export interface DraftCheckpoint {picks:Record<Team,string[]>;bans:Record<Team,(string|null)[]>}
export interface DraftPosition {picks:Record<Team,Pick[]>;bans:Record<Team,(string|null)[]>;draftStep:number;draftHistory:DraftCheckpoint[]}
export interface State {
 // Shared manual candidates for one Ranked run. Never part of lobby preparation.
 rankedEnemyPools?:Partial<Record<Role,string[]>>;
 lineups?:Partial<Record<Team,Partial<Record<Role,ImportedPlayer>>>>;lineupTeams?:Partial<Record<Team,{id:string;name:string}>>;statisticsLoading?:boolean;suggestionsLoading?:boolean;referenceKey?:string;openDraft?:boolean;draftMode?:DraftMode;draftStep?:number;draftHistory?:DraftCheckpoint[];phase:'setup'|'live'; side:'blue'|'red'; dataset:Dataset; players:Player[]; picks:Record<Team,Pick[]>; bans:Record<Team,(string|null)[]>; history:string[]; shrinkage?:ShrinkageModel;roleCatalogue?:RoleCatalogue;rolePools?:Partial<Record<Team,Partial<Record<Role,string[]>>>>}
export interface Room {suggested_swaps?:import('./swapActions').CollectiveSwap[];id:string;slug:string;name:string; host_id:string; version:number; undo_count?:number;redo_count?:number;draft_undo?:DraftPosition[];draft_redo?:DraftPosition[]; state:State}

export interface RoleSwapRequest {id:string;room_id:string;requester_id:string;target_id:string;from_role:Role;to_role:Role;created_at:string;expires_at:string;phase?:'setup'|'live';from_champion_id?:string|null;to_champion_id?:string|null}

export interface PickSwapRequest {
 id:string; room_id:string; requester_id:string;
 from_role:Role; to_role:Role; from_player_id:string; to_player_id:string;
 from_champion_id:string; to_champion_id:string|null;
 from_accepted:boolean; to_accepted:boolean; created_at:string; expires_at:string;
}

export interface AccountProfile {main_role?:Role|null;rank?:string|null;onboarding_complete:boolean;user_id:string;display_name:string;role_pools:Record<Role,string[]>;version:number;updated_at?:string}
