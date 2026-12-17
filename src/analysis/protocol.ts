import type {AnalysisContext,AnalysisInput} from './model';
import type {AnalysisConnection} from './data';
import type {SimulationResult} from './simulation';
export interface AnalysisTimings {loadingMs:number;preparationMs:number;simulationMs:number;statisticsMs:number;totalMs:number}
export interface LoadingDiagnostics {memoryRows:number;diskRows:number;downloadedRows:number;downloadBytes:number;persistentCache:boolean;source:'raw'|'compact-network'|'compact-cache'|'compact-memory';artifactRequests:number;artifactBytes:number;artifactDecodedBytes:number;artifactFallback?:string}
export type AnalysisWorkerRequest={type:'run';id:number;context:AnalysisContext;input:AnalysisInput;connection:AnalysisConnection}|{type:'cancel';id:number};
export type AnalysisWorkerMessage={type:'progress';id:number;phase:'loading'|'preparing'|'simulating';done:number;total:number}|{type:'result';id:number;result:SimulationResult;timings:AnalysisTimings;loading:LoadingDiagnostics}|{type:'error';id:number;message:string;kind:'population'|'sampling'|'data'};
