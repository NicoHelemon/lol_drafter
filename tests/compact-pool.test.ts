import {it,expect} from 'vitest';
import {arrangePool,poolCapacity} from '../src/components/CompactPool';
import {candidates} from '../src/domain/candidates';
import {initialState} from '../src/data/provider';

it.each([0,1,3,5,8,15,20,25])('preserves order within sources and counts every hidden option for %i candidates',count=>{
 const pool=Array.from({length:count},(_,i)=>String(i+1));
 const options=candidates([...pool,'99','100','101'],'Top','ally',initialState('local','Host'));
 const rows=arrangePool(options,pool,['99','1']);
 expect(rows.slice(0,count).map(r=>r.option.id)).toEqual(options.filter(o=>pool.includes(o.id)).map(o=>o.id));
 expect(rows.filter(r=>r.source==='Best fit')).toHaveLength(1);
 expect(rows.filter(r=>r.source==='Popular')).toHaveLength(2);
 expect(poolCapacity(320,48,6,38,rows.length)).toBe(rows.length<=6?rows.length:5);
});
it('shows unavailable members last and never duplicates the pick',()=>{
 const s=initialState('local','Host');
 s.picks.ally=[{role:'Top',championId:'58'}];
 s.bans.enemy[0]='122';
 const pool=['58','122'];
 const rows=arrangePool(candidates([...pool,'164'],'Top','ally',s),pool,['164']);
 expect(rows.map(r=>r.option.id)).toEqual(['164','122']);
 expect(rows[1].option.blocked).toBe(true);
});

it('reserves one counter track independently of board pool length', () => {
  // Six 48px portraits, six 6px gaps and a 38px counter.
  expect(poolCapacity(362, 48, 6, 38)).toBe(6);
  expect(poolCapacity(361.9, 48, 6, 38)).toBe(5);
  expect(poolCapacity(470, 48, 6, 38)).toBe(8);
  expect(poolCapacity(30, 48, 6, 38)).toBe(0);
  // Library cards can still show six portraits without the counter.
  expect(poolCapacity(320, 48, 6, 38, 6)).toBe(6);
  expect(poolCapacity(320, 48, 6, 38)).toBe(5);
});
