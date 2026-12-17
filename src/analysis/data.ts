import {supabase} from '../lib/client';
import {identity} from '../lib/rooms';
import {snapshotMetadata} from '../data/shared';
import {validateCatalogue} from '../domain/catalogue';
import {validateModel} from '../domain/shrinkage';
import {championIds} from '../data/provider';
import type {AnalysisContext} from './model';
export interface AnalysisConnection {url:string;key:string;token:string}
export async function analysisConnection():Promise<AnalysisConnection>{
 if(!supabase)throw Error('Live analysis data is unavailable in this local demo.');
 await identity();const {data:{session},error}=await supabase.auth.getSession();if(error)throw error;if(!session)throw Error('Could not open a data session. Please retry.');
 return {url:import.meta.env.VITE_SUPABASE_URL,key:import.meta.env.VITE_SUPABASE_ANON_KEY,token:session.access_token};
}
export async function readAnalysisContext(snapshot?:string,signal?:AbortSignal):Promise<AnalysisContext>{
 if(!supabase)throw Error('Live analysis data is unavailable in this local demo.');await analysisConnection();
 let sid=snapshot;
 const requestSignal=signal??new AbortController().signal;
 if(!sid){const {data,error}=await supabase.from('statistics_current').select('snapshot_id').abortSignal(requestSignal).single();if(error)throw error;sid=data.snapshot_id;}
 if(!sid||!/^[a-f0-9]{64}$/.test(sid))throw Error('Invalid analysis snapshot');
 const [metadata,calibration,catalogue]=await Promise.all([
  supabase.from('statistics_snapshots').select('metadata').eq('id',sid).abortSignal(requestSignal).single(),
  supabase.from('statistics_calibrations').select('model').eq('snapshot_id',sid).abortSignal(requestSignal).single(),
  supabase.from('statistics_role_catalogues').select('catalogue').eq('snapshot_id',sid).abortSignal(requestSignal).single(),
 ]);
 for(const r of [metadata,calibration,catalogue])if(r.error)throw r.error;
 if(metadata.data!.metadata.snapshotId!==sid)throw Error('Snapshot metadata mismatch');
 return {metadata:snapshotMetadata(metadata.data!.metadata),model:validateModel(calibration.data!.model),catalogue:validateCatalogue(catalogue.data!.catalogue,championIds)};
}
