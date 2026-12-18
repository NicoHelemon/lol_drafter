import {test,expect} from '@playwright/test';
import {swapFixture} from '../fixtures/swaps';
import {advanceDraft,stage,teamFor} from '../../src/domain/progression';
import {draftPosition} from '../../src/domain/draftHistory';
import {ROLES} from '../../src/domain/types';

for(const mode of ['open','ranked','tournament'] as const) test(mode+' shows read-only swap suggestions in a partial or guided Room',async({page})=>{
  let state=swapFixture();
  if(mode!=='open'){
    state.draftMode=mode;
    state.openDraft=false;
    const ally=state.picks.ally;
    state.picks.ally=[];
    while(stage(state)){
      const step=stage(state)!;
      if(step.kind==='pick'){
        const team=teamFor(state,step.side!);
        const picks=state.picks[team];
        for(let j=0;j<step.count;j++){
          const i=picks.length;
          if(team==='ally')picks.push(ally[i]);
          else picks.push({role:ROLES[i],championId:['122','59','84','51','89'][i]});
        }
      }
      state=advanceDraft(state);
    }
    state.rolePools!.enemy=Object.fromEntries(ROLES.map(r=>[r,state.picks.enemy.map(p=>p.championId)]));
    const enemy=state.picks.enemy;
    const mirrored=state.dataset.pairs.map(p=>({...p,
      candidateChampionId:enemy[ally.findIndex(a=>a.championId===p.candidateChampionId)].championId,
      otherChampionId:enemy[ally.findIndex(a=>a.championId===p.otherChampionId)].championId}));
    state.dataset.pairs.push(...mirrored);
    for(const a of ally)for(const b of enemy)for(const role of ROLES){
      state.dataset.pairs.push({candidateChampionId:a.championId,candidateRole:role,
        otherChampionId:b.championId,otherRole:b.role,relation:'vs',delta2:0,games:1000});
      state.dataset.pairs.push({candidateChampionId:b.championId,candidateRole:role,
        otherChampionId:a.championId,otherRole:a.role,relation:'vs',delta2:0,games:1000});
    }
  }
  const room={id:'swap-room',slug:'swap-room',name:'Swap room',state,version:0,host_id:mode==='open'?'local-player':'other',
    draft_undo:[draftPosition({...state,picks:{ally:state.picks.ally.slice(0,1),enemy:[]}})],undo_count:1};
  await page.goto('/');
  await page.evaluate(r=>{
    localStorage.setItem('draftroom-demo',JSON.stringify(r));
    localStorage.setItem('draftroom-current',r.slug);
  },room);
  await page.goto('/rooms/swap-room/draft');
  const panel=page.locator('.swap-panel'),rows=panel.locator('li');
  await expect(panel.locator('summary')).toContainText('Ally +');
  await expect(panel).not.toHaveAttribute('open','');
  const markers=page.locator('.swap-indicator');
  const linked=page.locator('[data-swap-highlight]');
  await expect(markers).toHaveCount(mode==='open'?5:10);
  const marker=markers.first();
  await marker.hover();
  await expect(linked).toHaveCount(5);
  await expect(page.getByRole('tooltip')).toHaveCount(1);
  await expect(page.getByRole('tooltip')).toContainText('Ally gain');
  await expect(panel).not.toHaveAttribute('open','');
  await page.locator('.tile-selected .champion-choice').first().hover({force:true});
  await expect(linked).toHaveCount(0);
  await expect(page.getByRole('tooltip')).toContainText('Individual score');
  await marker.focus();
  await expect(linked).toHaveCount(5);
  await page.keyboard.press('Escape');
  await expect(linked).toHaveCount(0);
  await marker.press('Enter');
  await expect(rows.last()).toBeFocused();
  await rows.first().hover();
  await expect(linked).toHaveCount(2);
  await rows.nth(1).hover();
  await expect(linked).toHaveCount(3);
  await panel.locator('summary').hover();
  await expect(linked).toHaveCount(0);
  await expect(rows).toHaveCount(4);
  await expect(panel).toContainText("Provisional");
  await expect(rows.last().locator('.swap-moves>div')).toHaveCount(5);
  for(const width of [1366,390]){
    await page.setViewportSize({width,height:900});
    expect(await panel.evaluate(e=>e.scrollWidth<=e.clientWidth+1)).toBe(true);
    if(mode==='open')await panel.screenshot({path:'test-results/swaps-'+width+'.png'});
  }
  await panel.getByRole('button',{name:'Show all'}).click();
  await expect(rows).toHaveCount(119);
  await panel.getByRole('button',{name:'Show less'}).click();
  await expect(rows).toHaveCount(4);
  if(mode==='open')await panel.getByRole('button',{name:'Enemy swaps'}).click();
  else {
    await page.getByRole('button',{name:/View suggested swap.*Enemy gain/}).first().click();
    await expect(panel.getByRole('button',{name:'Enemy swaps'})).toHaveAttribute('aria-pressed','true');
    await expect(rows.last()).toBeFocused();
  }
  if(mode==='open')await expect(panel).toContainText('Select at least two');
  else await expect(rows.first()).toContainText('Enemy gain +');
  expect(await page.evaluate(()=>JSON.parse(localStorage.getItem('draftroom-demo')!))).toEqual(room);
  if(mode==='open'){
    await panel.getByRole('button',{name:'Allied swaps'}).click();
    await page.getByRole('button',{name:'Undo',exact:true}).click();
    await expect(rows).toHaveCount(0);
    await expect(markers).toHaveCount(0);
    await page.getByRole('button',{name:'Redo',exact:true}).click();
    await expect(rows).toHaveCount(4);
    await expect(markers).toHaveCount(5);
    await page.setViewportSize({width:1366,height:1000});
    await panel.locator('summary').click();
    const top=page.locator('[data-drop-team="ally"][data-drop-role="Top"]');
    const jungle=page.locator('[data-drop-team="ally"][data-drop-role="Jungle"]');
    await top.locator('.tile-selected').dragTo(jungle);
    await expect(jungle.locator('.tile-selected')).toHaveAttribute('data-champion','58');
    await expect(top.locator('.tile-selected')).toHaveAttribute('data-champion','64');
    await expect(panel).not.toHaveAttribute('open','');
  }
});

test.describe('touch indicators',()=>{
  test.use({hasTouch:true,viewport:{width:390,height:844}});
  test('enemy-only gains use the raw threshold and a tap opens the best row',async({page})=>{
    const state=swapFixture(2);
    state.picks={ally:[],enemy:state.picks.ally};
    state.rolePools={enemy:state.rolePools!.ally};
    const room={id:'tiny',slug:'tiny',name:'Threshold',state,version:0,host_id:'local-player'};
    await page.goto('/');
    for(const delta of [1.79,1.8]){
      // The two values both display as +0.020, but only the second reaches 0.020.
      state.dataset.pairs.find(p=>p.delta2)!.delta2=delta;
      await page.evaluate(r=>{
        localStorage.setItem('draftroom-demo',JSON.stringify(r));
        localStorage.setItem('draftroom-current',r.slug);
      },room);
      await page.goto('/rooms/tiny/draft');
      const panel=page.locator('.swap-panel'),markers=page.locator('.swap-indicator');
      await expect(panel.locator('summary')).toContainText('Enemy +0.020');
      await expect(panel.locator('summary')).not.toContainText('Ally');
      if(delta<1.8){
        await expect(markers).toHaveCount(0);
        await panel.locator('summary').tap();
        await panel.getByRole('button',{name:'Enemy swaps'}).tap();
      }else{
        await expect(markers).toHaveCount(2);
        await markers.first().tap();
        await expect(panel.locator('li')).toBeFocused();
      }
      await expect(panel.locator('li')).toContainText('Enemy gain +0.020');
      await expect(page.locator('.swap-tip')).toHaveCount(0);
      expect(await page.evaluate(()=>JSON.parse(localStorage.getItem('draftroom-demo')!))).toEqual(room);
    }
  });
});
