import {test,expect,type Page} from '@playwright/test';
import {champions,initialState} from '../../src/data/provider';
import {ROLES} from '../../src/domain/types';

async function board(page:Page){
 const state=initialState('local-player','Host','ranked');
 state.phase='live';state.openDraft=true;state.side='red';
 state.players[0].role='Top';
 state.players[0].pool=champions.slice(0,21).map(c=>c.id);
 state.rolePools={ally:{Support:state.players[0].pool,Jungle:state.players[0].pool.slice(0,3)}};
 state.bans.enemy=champions.slice(0,5).map(c=>c.id);
 state.picks.ally=[{role:'Top',championId:champions[8].id}];
 const room={id:'compact',slug:'compact',name:'Compact test',state,host_id:'local-player',version:0};
 await page.goto('/');
 await page.evaluate(r=>{
  localStorage.setItem('draftroom-demo',JSON.stringify(r));
  localStorage.setItem('draftroom-current',r.slug);
 },room);
 await page.goto('/rooms/compact/draft');
 await expect(page.locator('.board-row')).toHaveCount(ROLES.length);
}
test('five steady rows with explicit candidates first, truthful overflow and no page scroll',async({page})=>{
 await board(page);
 const top=page.locator('.draft-cell.ally').first();
 const counts=[];
 for(const [width,height] of [[1280,650],[1366,768],[1440,900],[1920,1080],[960,768],[800,720]]){
  await page.setViewportSize({width,height});
  await page.evaluate(()=>new Promise<void>(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r()))));
  const rowHeights=await page.locator('.board-row').evaluateAll(rows=>rows.map(r=>r.clientHeight));
  expect(Math.max(...rowHeights)-Math.min(...rowHeights)).toBeLessThanOrEqual(1);
  expect(await page.evaluate(()=>[document.documentElement.scrollWidth,document.documentElement.scrollHeight])).toEqual([width,height]);
  const n=await top.locator('.pool-option').count();
  counts.push(n);
  await expect(top.locator('.pool-more')).toHaveText('+'+(20-n));
  await expect(top.locator('.tile-unavailable,.automatic-mark')).toHaveCount(0);
  await expect(top.locator('.tile-selected')).toHaveCount(1);
 }
 expect(counts[3]).toBeGreaterThan(counts[5]);
});
test('pool above Support exposes blocked and hidden champions, inspects scores, closes and selects',async({page})=>{
 await board(page);
 const support=page.locator('.draft-cell.ally').last();
 const more=support.locator('.pool-more'),grid=support.locator('.pool-grid');
 const before=await support.boundingBox();
 await more.click();
 await expect(grid.locator('.draft-champion-tile')).toHaveCount(21);
 await expect(grid.locator('.tile-unavailable')).toHaveCount(6);
 expect((await grid.boundingBox())!.y).toBeLessThan(before!.y);
 await grid.locator('.champion-choice:enabled').first().hover();
 await expect(page.getByRole('tooltip')).toBeVisible();
 await page.keyboard.press('Escape');
 await expect(more).toBeFocused();
 await more.click();await page.locator('.pool-head').click();await expect(grid).toHaveCount(0);
 await more.click();
 await page.setViewportSize({width:960,height:768});
 await expect(grid).toBeVisible();
 const target=grid.locator('.draft-champion-tile:not(.tile-unavailable)').last();
 const id=await target.getAttribute('data-champion');
 await target.locator('button').click();
 await expect(grid).toHaveCount(0);
 await expect(support.locator('.tile-selected')).toHaveAttribute('data-champion',id!);
 await support.locator('.tile-selected .champion-choice').click();
 await expect(support.locator('.tile-selected')).toHaveCount(0);
});
test('empty draft returns without confirmation',async({page})=>{
 await board(page);
 await page.evaluate(()=>{
  const r=JSON.parse(localStorage.getItem('draftroom-demo')!);
  r.state.picks.ally=[];r.state.bans.enemy.fill(null);
  localStorage.setItem('draftroom-demo',JSON.stringify(r));
 });
 await page.reload();
 page.on('dialog',d=>d.dismiss());
 await page.getByRole('button',{name:'Return to lobby'}).click();
 await expect(page.getByRole('button',{name:/Start draft/})).toBeVisible();
});
