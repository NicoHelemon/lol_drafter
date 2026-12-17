import {ROLES,type Pair,type Role,type RoleCatalogue} from '../../src/domain/types';
import {demoDataset} from '../../src/data/provider';
import {DEMO_MODEL} from '../../src/domain/shrinkage';
export const analysisSnapshot='a'.repeat(64);
export function analysisFixture(snapshot=analysisSnapshot){
 const allies=['58:Top','64:Jungle','103:Mid','202:ADC','89:Support'],enemies=['122:Top','164:Top','122:Jungle','56:Jungle','84:Mid','51:ADC','267:Support'];
 const keys=[...allies,...enemies,'43:Top'];
 const entries:RoleCatalogue['entries']=keys.map(key=>{const [championId,role]=key.split(':');return {championId,role:role as Role,games:enemies.includes(key)?key==='122:Top'?15000:5000:1000,lanePercent:allies.includes(key)?100:.1,pickPercent:0};});
 const catalogue:RoleCatalogue={schemaVersion:1,source:'Synthetic analysis test',context:{tier:'synthetic',windowDays:14},capturedAt:'2026-12-16T00:00:00Z',fictional:true,entries};
 const metadata={...demoDataset(),pairs:[],snapshotId:snapshot};
 const raw=(key:string):Pair[]=>{
  const [candidateChampionId,candidateRole]=key.split(':') as [string,Role];
  return keys.flatMap(other=>{const [otherChampionId,otherRole]=other.split(':') as [string,Role];if(candidateChampionId===otherChampionId)return [];return (['with','vs'] as const).flatMap(relation=>{
   if(relation==='with'&&(candidateRole===otherRole||key==='103:Mid'&&other==='89:Support'||key==='89:Support'&&other==='103:Mid'||key==='202:ADC'&&other==='58:Top'))return [];
   const targets:Record<string,number>={'122:Top':-45,'164:Top':90,'122:Jungle':-90};let delta2=0;
   if(relation==='vs'){if(key==='58:Top')delta2=targets[other]??0;else if(other==='58:Top')delta2=-(targets[key]??0);}
   return [{candidateChampionId,candidateRole,otherChampionId,otherRole,relation,delta2,games:625}];
  });});
 };
 return {metadata,catalogue,model:DEMO_MODEL,raw,keys,allies,enemies};
}
