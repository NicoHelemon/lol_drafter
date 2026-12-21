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
  const bans=await page.getByRole('region',{name:'Bans',exact:true}).boundingBox();
  const row=await page.locator('.board-row').first().boundingBox();
  const gap=row!.y-bans!.y-bans!.height;
  expect(gap).toBeGreaterThanOrEqual(0);
  expect(gap).toBeLessThanOrEqual(13);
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
 await more.click();await page.locator('.team-advantage').click();await expect(grid).toHaveCount(0);
 await more.click();
 await page.setViewportSize({width:960,height:768});
 await expect(grid).toBeVisible();
 const target=grid.locator('.draft-champion-tile:not(.tile-unavailable)').last();
 const id=await target.getAttribute('data-champion');
 await target.locator('button').click();
 await expect(grid).toHaveCount(0);
 await expect(support.locator('.tile-selected')).toHaveAttribute('data-champion',id!);
 await support.locator('.tile-selected .champion-choice').click();
 await expect(page.locator('.cc-dialog')).toBeVisible();await page.keyboard.press('Escape');await support.locator('.remove-pick').click();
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
 await page.getByRole('button',{name:'Back to lobby'}).click();
 await expect(page.getByRole('button',{name:/Start draft/})).toBeVisible();
});

test('hover crosses into the grid, leaves, then click keeps the pool open',async({page})=>{
 await board(page);
 const more=page.locator('.pool-more').first(),grid=page.locator('.pool-grid');
 await more.hover();
 await expect(grid).toBeVisible();
 await grid.locator('.champion-choice:enabled').first().hover();
 await expect(page.getByRole('tooltip')).toBeVisible();
 await page.locator('.brand').hover();
 await expect(grid).toHaveCount(0);
 await more.hover();
 await expect(grid).toBeVisible();
 await more.click();
 await page.locator('.brand').hover();
 await page.waitForTimeout(350);
 await expect(grid).toBeVisible();
 await page.keyboard.press('Escape');
 await expect(grid).toHaveCount(0);
 await expect(more).toBeFocused();
});

test('enemy suggestions use the visible pool even when better statistical fits are hidden',async({page})=>{
 const s=initialState('local-player','Host','tournament');
 s.phase='live';s.openDraft=true;
 s.picks={ally:[{role:'Top',championId:'266'}],enemy:[{role:'Mid',championId:'105'}]};
 const ids=['86','122','54','157','24','126','74','67'];
 s.roleCatalogue!.entries=ids.map((championId,i)=>({championId,role:'Top',lanePercent:100,games:30000-i*1000,pickPercent:10-i}));
 s.dataset.pairs=ids.flatMap((candidateChampionId,i)=>[
  {candidateChampionId,candidateRole:'Top',otherRole:'Top',otherChampionId:'266',relation:'vs',games:10000,delta2:i},
  {candidateChampionId,candidateRole:'Top',otherRole:'Mid',otherChampionId:'105',relation:'with',games:10000,delta2:i}
 ]);
 await page.goto('/');
 await page.evaluate(state=>{
  const r={id:'flex',slug:'flex',name:'Flex',host_id:'local-player',version:0,state};
  localStorage.setItem('draftroom-demo',JSON.stringify(r));
  localStorage.setItem('draftroom-current',r.slug);
 },s);
 await page.goto('/rooms/flex/draft');
 const top=page.getByRole('region',{name:'Top enemy picks'});
 const malphite=top.getByRole('button',{name:'Pick Malphite Top enemy'});
 await expect(top.locator('[data-best-fit]')).toHaveCount(3);
 await expect(malphite).toHaveCount(0);
 await page.getByRole('button',{name:'Draft settings'}).click();await page.getByRole('checkbox',{name:'Show best fits'}).uncheck();
 await malphite.hover();
 const tip=page.getByRole('tooltip');
 await expect(tip.locator('.contribution-row > .role-image')).toHaveCount(5);
 await expect(tip.locator('.contribution-row').first().locator('.contribution-cell').first()).toHaveAttribute('aria-label',/Against Top Aatrox/);
 await malphite.click();
 await expect(malphite).toHaveAttribute('aria-pressed','true');
 await expect(page.getByRole('alert')).toHaveCount(0);
});
