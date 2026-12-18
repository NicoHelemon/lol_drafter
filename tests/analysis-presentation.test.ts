import {it,expect} from 'vitest';
import {histogramScale,worstExamples} from '../src/analysis/presentation';

it('scales probability ticks to the peak, including tiny and degenerate distributions',()=>{
 for(const peak of [.0001,.003,.046,.07,.11,.2,.43,.8,.9,1]){
  const {top,precision}=histogramScale(peak);
  expect(top).toBeLessThanOrEqual(1);
  expect(top).toBeGreaterThanOrEqual(peak);
  expect(peak/top).toBeGreaterThanOrEqual(.8);
  expect(peak/top).toBeLessThanOrEqual(Math.max(.92,peak));
  expect(new Set([0,1,2,3,4].map(i=>(25*i*top).toFixed(precision))).size).toBe(5);
 }
});

it('keeps the worst and balanced examples first, then single changes, then role swaps',()=>{
 const teams=Uint16Array.of(1,2,3,4,5, 2,1,3,4,5, 1,2,3,4,6, 1,2,3,7,8);
 const overall=[0,1,2,3],balanced=[0,3];
 expect(worstExamples({overall,balanced},{teams})).toEqual([0,3,2,1]);
 expect(worstExamples({overall,balanced},{teams:new Uint16Array(20),allyTeams:teams})).toEqual([0,3,2,1]);
 expect(worstExamples({overall:[0,2],balanced:[0]},{teams})).toEqual([0,2]);
 expect(overall).toEqual([0,1,2,3]);
});
