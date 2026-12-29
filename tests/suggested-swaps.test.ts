import { swapAdvantage } from '../src/components/roomScore';
import {detailsLabel,localOffer,localReply} from '../src/domain/swapActions';
import {expect,it} from 'vitest';
import {swapFixture,synergy} from './fixtures/swaps';
import {swapPlan,evaluateSwaps,rankSwaps,swapIndex,slot} from '../src/domain/suggestedSwaps';
import {indexPairs} from '../src/domain/scoring';
import {teamAdvantage} from '../src/domain/teamScore';
import {StatisticsCache} from '../src/data/shared';
import {ROLES,type State,type Team} from '../src/domain/types';

function evaluate(s:State,team:Team='ally') {
  return evaluateSwaps(s,team,swapPlan(s,team),indexPairs(s.dataset.pairs));
}

it.each([0,1,2,3,4,5])('exhausts occupied roles only and matches Room scores for %i picks',n=>{
  const s=swapFixture(n),copy=structuredClone(s);
  const count=[0,0,1,5,23,119][n];
  const plan=swapPlan(s,'ally');
  expect(plan.assignments).toHaveLength(count);
  expect(new Set(plan.assignments.map(a=>a.map(slot).join('|'))).size).toBe(count);
  expect(plan.keys).toHaveLength(n*(n-1));
  const result=evaluate(s);
  expect(result.all).toHaveLength(count);
  for(const row of result.all){
    const picks=s.picks.ally.map(p=>row.moves.find(m=>m.current.role===p.role)?.proposed??p);
    const projected=teamAdvantage({...s,picks:{...s.picks,ally:picks}});
    expect(row.after).toBe(projected.value);
    expect(row.provisional).toBe(true);
    expect(row.gain).toBe(projected.value!-teamAdvantage(s).value!);
  }
  if(n===5){
    expect(result.frontier.map(r=>r.moves.length)).toEqual([2,3,4,5]);
    const orders=result.all.map(r=>ROLES.map(role=>r.moves.find(m=>m.current.role===role)?.proposed.championId??s.picks.ally.find(p=>p.role===role)!.championId).join(','));
    expect(orders).toEqual(expect.arrayContaining(['64,103,202,412,58','64,103,202,58,412','64,58,202,103,412','64,103,58,412,202']));
  }
  expect(s).toEqual(copy);
});

it('finds a triangle even when each two-way trade loses',()=>{
  const s=swapFixture(3);
  for(const p of s.dataset.pairs){
    const target=(id:string)=>ROLES[(['58','64','103'].indexOf(id)+1)%3];
    if(p.delta2)p.delta2=target(p.candidateChampionId)===p.candidateRole&&target(p.otherChampionId)===p.otherRole?1:-3;
  }
  const result=evaluate(s);
  expect(result.evaluated).toBe(5);
  expect(result.all.map(r=>r.moves.length)).toEqual([3]);
});

it('inverts the index and preserves gain, including the other team score',()=>{
  const s=swapFixture(2);
  s.picks.enemy=[{role:'Mid',championId:'99'}];
  for(const pick of s.picks.ally)for(const role of ['Jungle','Top'] as const)
    s.dataset.pairs.push({...synergy({...pick,role},s.picks.enemy[0],role===pick.role?-4:2),relation:'vs'});
  const row=evaluate(s).all[0];
  expect(row.gain).toBeCloseTo(14/90);
  s.picks={ally:s.picks.enemy,enemy:s.picks.ally};
  s.rolePools={enemy:s.rolePools!.ally};
  const reversed=evaluate(s,'enemy').all[0];
  expect(reversed.gain).toBe(row.gain);
  expect(reversed.after).toBe(-row.after);
  expect(reversed.before).toBe(-row.before);
});

it('requires each move to be explicit or flex eligible, leaving exotic incumbents alone',()=>{
  const s=swapFixture(3);
  s.rolePools={ally:{Jungle:['58']}};
  s.roleCatalogue!.entries=[];
  s.lineups={ally:{Jungle:{id:'a',name:'Imported',main_role:'Mid',rank:null}}};
  expect(swapPlan(s,'ally').keys).toEqual([]);
  const flex={championId:'64',role:'Top' as const,lanePercent:5,pickPercent:0,games:4999};
  s.roleCatalogue!.entries.push(flex);
  expect(swapPlan(s,'ally').keys).toEqual([]);
  flex.games++;flex.lanePercent=4.99;
  expect(swapPlan(s,'ally').keys).toEqual([]);
  flex.lanePercent=5;
  expect(swapPlan(s,'ally').keys).toEqual(['58:Jungle','64:Top']);
  s.roleCatalogue!.entries=[];
  s.players[0]={...s.players[0],role:'Top',pool:['64']};
  expect(evaluate(s).evaluated).toBe(1);
  s.rolePools.ally!.Jungle=[];
  expect(evaluate(s).evaluated).toBe(0);
});

it('distinguishes observed zeros, unavailable directions, and missing unchanged edges',()=>{
  const s=swapFixture(4);
  s.rolePools={ally:{Top:['64'],Jungle:['58']}};
  const unchanged=s.dataset.pairs.filter(p=>p.candidateChampionId==='103'&&p.otherChampionId==='202');
  for(const p of unchanged)p.delta2=null;
  expect(evaluate(s).all).toHaveLength(1);
  const [before,after]=s.dataset.pairs.filter(p=>p.candidateChampionId==='58'&&p.otherChampionId==='64'&&
    [p.candidateRole,p.otherRole].every(r=>r==='Jungle'||r==='Top'));
  expect(before.delta2).toBe(0);
  before.games=0;
  expect(evaluate(s).skipped).toBe(1);
  before.games=625;after.delta2=null;
  expect(evaluate(s).skipped).toBe(1);
  after.delta2=2;
  s.dataset.pairs=s.dataset.pairs.filter(p=>!(p.candidateChampionId==='64'&&p.otherChampionId==='202'));
  expect(evaluate(s).skipped).toBe(1);
});

it('uses raw gains, stable tie breaks, visible positives and the strict frontier',()=>{
  const sample=evaluate(swapFixture()).frontier;
  const rows=[.145,.178,.163,.192].map((gain,i)=>({...sample[i],gain,key:String(i)}));
  const result=rankSwaps([...rows,{...rows[0],key:'a'},{...rows[0],gain:.00049},{...rows[0],gain:-1}]);
  expect(result.frontier.map(r=>r.key)).toEqual(['0','1','3']);
  expect(result.all.map(r=>r.key)).toEqual(['3','1','2','0','a']);
  rows[1].gain=.145;
  expect(rankSwaps(rows.reverse()).frontier.map(r=>r.key)).toEqual(['0','2','3']);
  expect(rankSwaps([{...rows[3],gain:.14501,key:'b'},rows[3]]).frontier[0].key).toBe('b');
});

it('shares pending reads, distinguishes omitted shards from empty rows, retries and isolates snapshots',async()=>{
  const s=swapFixture(2),keys=swapPlan(s,'ally').keys;
  const data={...s.dataset,snapshotId:'a'.repeat(64)};
  const calls:string[][]=[];
  const cache=new StatisticsCache(async (_,batch)=>{
    calls.push(batch);
    if(calls.length===1)throw Error('offline');
    return batch.filter((_,i)=>calls.length!==2||i===0).map(candidate_key=>({candidate_key,pairs:s.dataset.pairs.filter(p=>p.candidateChampionId+':'+p.candidateRole===candidate_key)}));
  });
  await expect(cache.swapFragments(data,keys)).rejects.toThrow('offline');
  await expect(cache.swapFragments(data,keys)).rejects.toThrow('Incomplete');
  const [extra]=await Promise.all([cache.swapFragments(data,keys),cache.swapFragments(data,keys)]);
  expect(calls).toEqual([keys,keys,[keys[1]]]);
  const base=indexPairs(s.dataset.pairs.filter(p=>p.candidateRole==='Top'));
  const original=new Map(base);
  expect(evaluateSwaps(s,'ally',swapPlan(s,'ally'),swapIndex(s,base,extra)).all).toEqual(evaluate(s).all);
  expect(base).toEqual(original);
  await cache.swapFragments({...data,snapshotId:'b'.repeat(64)},keys);
  expect(calls).toHaveLength(4);
});

it('keeps the entire list but conditions the detail control on raw gain even for a single duo',()=>{
  const [simple,triangle]=evaluate(swapFixture(3)).frontier;
  const small={...simple,gain:.01999},large={...simple,gain:.020};
  expect(detailsLabel([],[])).toBeNull();
  expect(detailsLabel([small,small],[])).toBeNull();
  expect(detailsLabel([large],[large])).toBe('Suggested swaps');
  expect(detailsLabel([large,small],[])).toBe('Suggested swaps');
  expect(detailsLabel([],[triangle])).toBe('Suggested swaps');
  expect(detailsLabel([triangle],[large,small])).toBe('Suggested swaps');
});

it('asks the sole other human and applies the entire cycle locally only after consent',()=>{
  const state=swapFixture(3),[,triangle]=evaluate(state).frontier;
  const role=triangle.moves[0].current.role;
  state.players=[{role,id:'a',name:'A',pool:state.rolePools!.ally![role]!},{role:null,id:'b',name:'B',pool:[]}];
  const room={state,version:0,id:'r',host_id:'b',slug:'test',name:'Test'};
  const offer={...triangle,team:'ally' as const,projected:false};
  const request=localOffer(room,'b',offer,0);
  const q=request.suggested_swaps![0];
  expect(q.required).toEqual(['a']);
  expect(q.accepted).toEqual([]);
  expect(()=>localReply(request,'b',q.id,true,1)).toThrow();
  expect(()=>localReply(request,'a',q.id,true,5000)).toThrow();
  const reply=localReply(request,'a',q.id,true,4999);
  expect(reply.undo_count).toBe(1);
  expect(reply.state.players).toEqual(state.players);
  for(const {proposed} of triangle.moves)expect(reply.state.picks.ally).toContainEqual(proposed);
  expect(localOffer(room,'a',offer).state).toEqual(reply.state);
  state.picks.ally.pop();
  expect(()=>localOffer(room,'b',offer)).toThrow();
});

it('displays unrounded allied changes independently of team gain and normalizes negative zero',()=>{
  expect(swapAdvantage({before:0.1,after:-0.2})).toEqual({
    before:'+0.100',after:'−0.200',delta:'−0.300',short:'Change in draft advantage −0.300',
  });
  expect(swapAdvantage({before:0.1004,after:-0.2004}).delta).toBe('−0.301');
  expect(swapAdvantage({before:-0.0001,after:-0.0002})).toMatchObject({
    before:'0.000',after:'0.000',delta:'0.000',
  });
});
