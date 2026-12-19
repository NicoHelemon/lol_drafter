import {it,expect} from 'vitest';
import {champions} from '../src/data/provider';
import {ROLES,type Role,type ScoutPlayer,type ScoutTeam} from '../src/domain/types';
import {emptyRolePools} from '../src/domain/scouting';
import {AnalysisCorpus,prepareAnalysis,NoLegalTeamsError,type AnalysisInput} from '../src/analysis/model';
import {Simulation,describeScores} from '../src/analysis/simulation';
import {ExactAnalysis,describeWeightedScores,combinationBound,EXACT_MAX_COMBINATIONS} from '../src/analysis/exact';
import {emptyAnalysisTeam,importAnalysisPlayer,importAnalysisTeam,editAnalysisPool,seatPool} from '../src/analysis/teams';
import {analysisFixture} from './fixtures/analysis-state';
const input=():AnalysisInput=>({picks:ROLES.map((role,i)=>({role,championId:['58','64','103','202','89'][i]})),bans:[],seed:20261216});
function fixture(){const f=analysisFixture(),c=new AnalysisCorpus(champions.map(c=>c.id),f);for(const role of ROLES)for(const champion of champions){const k=`${champion.id}:${role}`;c.apply(c.pack(k,f.keys.includes(k)?f.raw(k):[]));}return c;}
function finish<T extends Simulation|ExactAnalysis>(s:T,chunk=5000){while(!s.done)s.step(chunk);return s.finish();}
const pool=(champions:string[])=>({kind:'pool' as const,champions});
it('enumerates conditioned mixed-role probabilities, scores and coverage exactly',()=>{
 const p=prepareAnalysis(fixture(),input()),r=finish(new ExactAnalysis(p,1),1);
 expect(r.method).toBe('exact');expect(r.N).toBe(3);expect(r.attempts).toBe(4);expect(r.acceptance).toBeCloseTo(.625,14);expect([...r.weights!]).toEqual([.6,.2,.2]);expect([...r.scores]).toEqual([-1,2,0]);expect(r.mean).toBeCloseTo(-.2,14);expect(r.variance).toBeCloseTo(1.36,14);expect(r.q10).toBe(-1);expect(r.q90).toBe(2);expect(r.worst10Average).toBe(-1);expect(r.favorable).toBeCloseTo(.2,14);expect(r.coverage.overall.total).toBeCloseTo(45,12);expect(r.contributions.sum).toBeCloseTo(r.mean,14);
 const sampled=finish(new Simulation(p,937));
 // Compare Monte Carlo within five sampling standard errors, not a fixed rounding tolerance.
 expect(Math.abs(sampled.mean-r.mean)).toBeLessThan(5*r.standardDeviation/Math.sqrt(sampled.N));
 const fourth=r.scores.reduce((s,x,i)=>s+r.weights![i]*(x-r.mean)**4,0);
 expect(Math.abs(sampled.variance-r.variance)).toBeLessThan(5*Math.sqrt((fourth-r.variance**2)/sampled.N));
 expect(Math.abs(sampled.favorable-r.favorable)).toBeLessThan(5*Math.sqrt(r.favorable*(1-r.favorable)/sampled.N));expect(sampled.worst10Average).toBe(r.worst10Average);
});
it('uses uniform explicit pools with no role-share or games filter and preserves flex exclusions',()=>{
 const c=fixture(),i=input();i.enemy={Top:pool(['122','164']),Jungle:pool(['122','56']),Mid:pool(['84']),ADC:pool(['51']),Support:pool(['267'])};
 const r=finish(new ExactAnalysis(prepareAnalysis(c,i),99));expect(r.N).toBe(3);for(const w of r.weights!)expect(w).toBeCloseTo(1/3,14);expect(r.mean).toBeCloseTo(1/3,14);
 i.enemy.Top=pool(['43']);i.enemy.Jungle={kind:'fixed',championId:'888'};const exotic=finish(new ExactAnalysis(prepareAnalysis(c,i),1));expect(exotic.N).toBe(1);expect(exotic.population[0].available).toBe(1);expect(exotic.coverage.overall.missing).toBeGreaterThan(8);expect(c.keys(i)).toContain('888:Jungle');
});
it('mixes general weighted roles with uniform pools and fixed champions',()=>{
 const i=input();i.enemy={Jungle:{kind:'fixed',championId:'56'},Mid:pool(['84']),ADC:pool(['51']),Support:pool(['267'])};
 const p=prepareAnalysis(fixture(),i),r=finish(new ExactAnalysis(p,1));expect(r.N).toBe(2);expect([...r.weights!]).toEqual([.75,.25]);expect(r.mean).toBe(-.25);expect(p.population[0].source).toBeUndefined();expect(p.population[1].source).toBe('fixed');
});
it('distinguishes general population from explicit empty/exhausted pools and detects Hall conflicts',()=>{
 const c=fixture(),i=input();expect(()=>prepareAnalysis(c,i)).not.toThrow();
 for(const choices of [[],['58'],['122']]){i.enemy={Top:pool(choices)};i.bans=choices.includes('122')?['122']:[];expect(()=>prepareAnalysis(c,i)).toThrow(NoLegalTeamsError);}
 i.bans=[];i.enemy=Object.fromEntries(ROLES.map(r=>[r,pool(['122'])]));expect(()=>prepareAnalysis(c,i)).toThrow(NoLegalTeamsError);
 i.enemy={Top:{kind:'fixed',championId:'58'}};expect(()=>prepareAnalysis(c,i)).toThrow(NoLegalTeamsError);
});
it('computes lower expected shortfall with a fractional probability at the boundary',()=>{
 const r=describeWeightedScores(Float64Array.from([-4,2,8]),Float64Array.from([.04,.2,.76]));expect(r.worst10Average).toBeCloseTo(-.4,14);expect(r.q10).toBe(2);expect(r.mean).toBeCloseTo(6.32,14);
 const equal=describeScores(Float64Array.from([-4,2,8]));expect(equal.worst10Average).toBeCloseTo(-4,14);
 const zeros=describeWeightedScores(Float64Array.from([-1,0,2]),Float64Array.from([.05,.25,.7]));expect(zeros.histogram.find(b=>b.index===0)?.zeroMass).toBe(.25);expect(zeros.histogram.reduce((s,b)=>s+b.mass,0)).toBe(1);expect(zeros.neutral).toBe(.25);
 expect(()=>describeWeightedScores(Float64Array.from([1]),Float64Array.from([-1]))).toThrow();
 const many=Float64Array.from({length:1000},(_,i)=>i),uniform=describeWeightedScores(many,new Float64Array(1000).fill(.001));expect(uniform.q10).toBe(99);expect(uniform.worst10Average).toBe(49.5);
});
it('keeps enumeration chunking reproducible and bounds the Cartesian work including invalid teams',()=>{
 const p=prepareAnalysis(fixture(),input());expect(finish(new ExactAnalysis(p,7),1)).toEqual(finish(new ExactAnalysis(p,7),5000));p.pools=p.pools.map(pool=>Array(12).fill(pool[0]));expect(combinationBound(p)).toBeGreaterThan(EXACT_MAX_COMBINATIONS);expect(()=>new ExactAnalysis(p,1)).toThrow('bounded');
});
const player=(id:string,name:string,main_role:Role):ScoutPlayer=>({id,name,main_role,rank:'Diamond IV',role_pools:{...emptyRolePools(),Top:['122'],Mid:['13']},version:2});
it('retains complete player identities and all secondary-role pools in isolated local imports',()=>{
 const p=player('n','Nicolas','Top');const t=importAnalysisPlayer(emptyAnalysisTeam(),'Mid',p),s=t.seats.Mid;
 expect(s.player?.identity).toEqual({id:'n',name:'Nicolas',mainRole:'Top',rank:'Diamond IV',version:2});expect(seatPool(s,'Mid')).toEqual(['13']);expect(s.player?.pools.Top).toEqual(['122']);
 const edited=editAnalysisPool(t,'Mid',['13','84']);expect(edited.seats.Mid.player?.pools.Mid).toEqual(['13','84']);expect(t.seats.Mid.player?.pools.Mid).toEqual(['13']);expect(p.role_pools.Mid).toEqual(['13']);expect(edited.seats.Mid.player?.importedPools.Mid).toEqual(['13']);
 const moved=importAnalysisPlayer(edited,'Top',p);expect(moved.seats.Mid.player).toBeUndefined();expect(moved.seats.Top.player?.pools.Mid).toEqual(['13','84']);expect(moved.seats.Top.player?.identity.id).toBe('n');
});
it('imports all five profiles without flattening their secondary roles or mutating the saved team',()=>{
 const players=ROLES.map((r,i)=>player(String(i),`P${i}`,r)),source:ScoutTeam={id:'t',name:'Team',version:5,roster:Object.fromEntries(ROLES.map((r,i)=>[r,String(i)])) as Record<Role,string>};
 const imported=importAnalysisTeam(source,players);expect(imported.source).toEqual({id:'t',name:'Team',version:5});for(const r of ROLES)expect(imported.seats[r].player?.pools.Mid).toEqual(['13']);
 editAnalysisPool(imported,'Top',[]);expect(players[0].role_pools.Top).toEqual(['122']);expect(source.roster.Top).toBe('0');
 expect(()=>importAnalysisTeam(source,players.slice(1))).toThrow('unavailable');
});

it('distinguishes vacancies from identified players without candidates',()=>{
 const p=player('s','Scout','Mid');p.role_pools.Top=[];
 const t:ScoutTeam={id:'t',name:'Team',version:1,roster:{Top:null,Jungle:null,Mid:null,ADC:null,Support:null}};
 expect(()=>importAnalysisTeam(t,[p])).toThrow('No players');
 t.roster.Top=p.id;
 const {seats}=importAnalysisTeam(t,[p]);
 expect(seats.Top.player?.identity.id).toBe(p.id);
 expect(seats.Top.poolEnabled).toBe(true);
 expect(seats.Mid).toEqual(emptyAnalysisTeam().seats.Mid);
});
