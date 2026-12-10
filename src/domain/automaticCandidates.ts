import type {State,Team,Role,Pair} from './types';
import {champions} from '../data/provider';
import {rolePool} from './rolePools';
import {unavailable} from './scoring';
import {bestFitCandidates} from './bestFits';

export function draftCandidates(s:State,team:Team,role:Role,showBestFits=true,index?:Map<string,Pair>){
 const explicit=rolePool(s,team,role),selected=s.picks[team].find(p=>p.role===role)?.championId;
 if(!s.draftMode||s.phase!=='live')return {pool:explicit,bestFits:[] as string[]};
 const bestFits=showBestFits?bestFitCandidates(s,team,role,index):[];
 const ids=[...new Set([...(selected?[selected]:[]),...explicit,...bestFits])],used=unavailable(s);
 // Personal choices and best fits share the five-option minimum. Generated
 // fillers stay local and never become personal candidates or selected picks.
 if(ids.length<5){
  const metadata=new Map(s.roleCatalogue?.entries.filter(p=>p.role===role).map(p=>[p.championId,p]));
  const popular=[...champions].sort((a,b)=>Number((metadata.get(b.id)?.lanePercent??0)>=5)-Number((metadata.get(a.id)?.lanePercent??0)>=5)||(metadata.get(b.id)?.games??-1)-(metadata.get(a.id)?.games??-1)||a.name.localeCompare(b.name,'en'));
  for(const c of popular){if(ids.length>=5)break;if(!ids.includes(c.id)&&!used.has(c.id))ids.push(c.id);}
 }
 return {pool:ids,bestFits};
}
export function automaticPool(s:State,team:Team,role:Role,showBestFits=true):string[]{return draftCandidates(s,team,role,showBestFits).pool;}
