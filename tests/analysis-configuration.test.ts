import {it,expect} from 'vitest';
import {ROLES,type RoleCatalogue,type ScoutPlayer} from '../src/domain/types';
import {enemyPopulation,clearAnalysisSelections,selectAnalysisComposition,configurationSpace} from '../src/analysis/configuration';
import {emptyAnalysisTeam,editAnalysisPool,importAnalysisPlayer,seatPool} from '../src/analysis/teams';
import {searchInput,type SearchInput} from '../src/analysis/search';
import {AnalysisCorpus,hasLegalTeam,prepareAnalysis} from '../src/analysis/model';
import {ExactAnalysis} from '../src/analysis/exact';
import {histogramDomain} from '../src/analysis/presentation';
import {analysisFixture} from './fixtures/analysis-state';
import {champions} from '../src/data/provider';
const selected=['58','64','103','202','89'];
const base=()=>ROLES.reduce((team,role,i)=>editAnalysisPool(team,role,[selected[i]]),emptyAnalysisTeam());
const player:ScoutPlayer={id:'p',name:'Nicolas',main_role:'Top',rank:'Diamond IV',version:1,role_pools:{Top:['58','43'],Jungle:[],Mid:['13'],ADC:[],Support:[]}};
it('infers the existing enemy models from untouched, custom, singleton and explicitly selected cards',()=>{
 let enemy=emptyAnalysisTeam();expect(enemyPopulation(enemy)?.Top).toEqual({kind:'general'});
 enemy=editAnalysisPool(enemy,'Top',['122','164']);expect(enemyPopulation(enemy)?.Top).toEqual({kind:'pool',champions:['122','164']});
 enemy.seats.Top.fixed='164';expect(enemyPopulation(enemy)?.Top).toEqual({kind:'fixed',championId:'164'});
 enemy=clearAnalysisSelections(enemy);expect(enemyPopulation(enemy)?.Top).toEqual({kind:'pool',champions:['122','164']});
 enemy=editAnalysisPool(enemy,'Top',['122']);expect(enemyPopulation(enemy)?.Top).toEqual({kind:'fixed',championId:'122'});
 enemy=editAnalysisPool(enemy,'Top',[]);expect(enemyPopulation(enemy)?.Top).toEqual({kind:'general'});
 const imported=importAnalysisPlayer(enemy,'Jungle',player);expect(enemyPopulation(imported)?.Jungle).toEqual({kind:'pool',champions:[]});
});
it('clears and selects explicit champions without changing pools, imported identities or secondary pools',()=>{
 const original=importAnalysisPlayer(base(),'Top',player),before=structuredClone(original),picks=ROLES.map((role,i)=>({role,championId:selected[i]}));
 const chosen=selectAnalysisComposition(original,picks);expect(ROLES.map(r=>chosen.seats[r].fixed)).toEqual(selected);expect(original).toEqual(before);
 const clear=clearAnalysisSelections(chosen);expect(ROLES.every(r=>!clear.seats[r].fixed)).toBe(true);expect(clear.seats.Top.player).toEqual(before.seats.Top.player);for(const r of ROLES)expect(seatPool(clear.seats[r],r)).toEqual(seatPool(before.seats[r],r));expect(player.role_pools.Mid).toEqual(['13']);
});
it('distinguishes a singleton composition, multiple candidates, explicit selections and missing candidates',()=>{
 const f=analysisFixture(),ids=new Set(champions.map(c=>c.id));let team=base();let input=searchInput(team,[],undefined,7);
 expect(configurationSpace(input,f.catalogue,ids)).toMatchObject({kind:'unique',exactCount:1,picks:ROLES.map((role,i)=>({role,championId:selected[i]}))});
 team=editAnalysisPool(team,'Top',['58','43']);input=searchInput(team,[],undefined,7);expect(configurationSpace(input,f.catalogue,ids).kind).toBe('multiple');
 team.seats.Top.fixed='58';expect(configurationSpace(searchInput(team,[],undefined,7),f.catalogue,ids).kind).toBe('unique');
 team=editAnalysisPool(team,'Mid',[]);expect(configurationSpace(searchInput(team,[],undefined,7),f.catalogue,ids).kind).toBe('incompatible'); // only one eligible Mid for both sides
});
it('uses global champion uniqueness and enemy pools to recognize unique and impossible allied compositions',()=>{
 const f=analysisFixture(),ids=new Set(champions.map(c=>c.id));const input=searchInput(base(),[],{Top:{kind:'pool',champions:['58','122']},Jungle:{kind:'fixed',championId:'122'},Mid:{kind:'fixed',championId:'84'},ADC:{kind:'fixed',championId:'51'},Support:{kind:'fixed',championId:'267'}},8);
 input.pools.Top=['58','43'];expect(configurationSpace(input,f.catalogue,ids)).toMatchObject({kind:'unique',picks:[{role:'Top',championId:'43'},...ROLES.slice(1).map((role,i)=>({role,championId:selected[i+1]}))]});
 input.pools.Top=['58'];expect(configurationSpace(input,f.catalogue,ids).kind).toBe('incompatible');
 input.enemy={};input.pools.Top=['58','64'];input.pools.Jungle=['58'];expect(configurationSpace(input,f.catalogue,ids)).toMatchObject({kind:'unique',picks:[{role:'Top',championId:'64'},{role:'Jungle',championId:'58'},...ROLES.slice(2).map((role,i)=>({role,championId:selected[i+2]}))]});
});
it('does not reinterpret excluded pools or empty imported pools as a general enemy population',()=>{
 const f=analysisFixture(),ids=new Set(champions.map(c=>c.id));let enemy=editAnalysisPool(emptyAnalysisTeam(),'Top',['122','164']);const input=searchInput(base(),['122','164'],enemyPopulation(enemy),9);
 expect(configurationSpace(input,f.catalogue,ids).kind).toBe('incompatible');expect(enemyPopulation(enemy)?.Top).toEqual({kind:'pool',champions:['122','164']});
 enemy=importAnalysisPlayer(emptyAnalysisTeam(),'Jungle',player);expect(configurationSpace(searchInput(base(),[],enemyPopulation(enemy),9),f.catalogue,ids)).toMatchObject({kind:'incomplete',message:expect.stringContaining('imported Jungle enemy pool is empty')});
});
it('agrees with brute-force allied assignments and existing enemy feasibility on many overlapping pool configurations',()=>{
 const ids=Array.from({length:14},(_,i)=>String(i+1)),known=new Set(ids),catalogue={...analysisFixture().catalogue,entries:[]} as RoleCatalogue;let state=711;
 const random=()=>{state=(Math.imul(state,1664525)+1013904223)>>>0;return state;},pool=()=>[...new Set(Array.from({length:1+random()%3},()=>ids[random()%ids.length]))];
 for(let trial=0;trial<200;trial++){
  const input:SearchInput={pools:Object.fromEntries(ROLES.map(r=>[r,pool()])) as SearchInput['pools'],locks:{},bans:[],seed:5,enemy:Object.fromEntries(ROLES.map(r=>[r,{kind:'pool',champions:pool()}]))};
  let count=0;const chosen:string[]=[];
  function visit(r:number){if(count>1)return;if(r===5){const ps=ROLES.map(role=>{const p=input.enemy![role]!;return (p.kind==='pool'?p.champions:[]).filter(id=>!chosen.includes(id)).map(id=>({champion:Number(id),key:0,weight:1}));});if(hasLegalTeam(ps))count++;return;}for(const id of input.pools[ROLES[r]])if(!chosen.includes(id)){chosen.push(id);visit(r+1);chosen.pop();}}
  visit(0);expect(configurationSpace(input,catalogue,known).kind).toBe(count===0?'incompatible':count===1?'unique':'multiple');
 }
});
it('preserves all statistics and directional coverage for equivalent inferred and explicit enemy configurations',()=>{
 const f=analysisFixture(),ids=[...new Set(f.keys.map(k=>k.split(':')[0]))],data=new AnalysisCorpus(ids,f);for(const id of ids)for(const role of ROLES)data.apply(data.pack(`${id}:${role}`,f.raw(`${id}:${role}`)));
 const picks=ROLES.map((role,i)=>({role,championId:selected[i]}));let enemy=emptyAnalysisTeam();enemy=editAnalysisPool(enemy,'Top',['122','164']);enemy=editAnalysisPool(enemy,'Jungle',['122','56']);
 const implied=enemyPopulation(enemy),explicit={Top:{kind:'pool' as const,champions:['122','164']},Jungle:{kind:'pool' as const,champions:['122','56']}};
 const run=(enemy:typeof implied)=>{const sim=new ExactAnalysis(prepareAnalysis(data,{picks,enemy,bans:[],seed:81}),81);while(!sim.done)sim.step();return sim.finish();};expect(run(implied)).toEqual(run(explicit));
 const {population:poolPopulation,...singlePool}=run({Top:{kind:'pool',champions:['122']}});const {population:fixedPopulation,...fixed}=run({Top:{kind:'fixed',championId:'122'}});expect(singlePool).toEqual(fixed);expect(poolPopulation[0].source).toBe('pool');expect(fixedPopulation[0].source).toBe('fixed');
});
it('centers all histogram domains on zero while keeping complete 0.025-width bins visible',()=>{
 for(const indices of [[0],[-1],[40],[0,80],[-120,-2,0,12],[-3000,0]]){const bins=indices.map(index=>({index,count:1,zero:0,mass:1/indices.length})),domain=histogramDomain(bins);expect(domain.lo).toBe(-domain.hi);for(const bin of bins){expect(bin.index).toBeGreaterThanOrEqual(domain.lo);expect(bin.index+1).toBeLessThanOrEqual(domain.hi);}expect(domain.hi-domain.lo).toBeGreaterThan(0);}
});
