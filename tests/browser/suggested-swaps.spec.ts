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
  await expect(panel.locator('.swap-toggle')).toHaveText('View alternatives');
  await expect(panel.locator('.swap-toggle')).toHaveAttribute('aria-expanded','false');
  const markers=page.locator('.swap-indicator');
  const linked=page.locator('[data-swap-highlight]');
  if(mode==='ranked'){
    // The prepared flex pools alone must never qualify enemy swaps in Ranked.
    await expect(markers).toHaveCount(5);
    await expect(page.locator('.draft-cell.enemy .swap-indicator')).toHaveCount(0);
    // Simulate the same candidates entered during this run, then reconnect.
    room.state.rankedEnemyPools=structuredClone(state.rolePools!.enemy);
    await page.evaluate(r=>localStorage.setItem('draftroom-demo',JSON.stringify(r)),room);
    await page.reload();
  }
  await expect(markers).toHaveCount(mode==='open'?5:10);
  const marker=markers.first();
  await marker.hover();
  await expect(linked).toHaveCount(5);
  await expect(page.getByRole('tooltip')).toHaveCount(1);
  const change = 'Change in draft advantage +0.222';
  await expect(page.getByRole('tooltip')).toContainText(change);
  await expect(marker).toHaveAccessibleName(/Allied swaps, Change in draft advantage \+0\.222/);
  await expect(panel.locator('.swap-toggle')).toHaveAttribute('aria-expanded','false');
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
  await panel.locator('.swap-toggle').hover();
  await expect(linked).toHaveCount(0);
  await expect(rows).toHaveCount(4);
  await expect(panel).toContainText("Provisional");
  await expect(rows.last().locator('.swap-moves>div')).toHaveCount(5);
  const comparison = rows.first().locator('.swap-comparison');
  const enemyHint = 'A lower draft advantage favors the enemy.';
  await expect(comparison).toHaveText('Draft advantage 0.000 → +0.089 (+0.089)');
  await expect(panel).not.toContainText(enemyHint);
  const content = panel.locator('.swap-content');
  for(const viewport of [{width:1366,height:768},{width:390,height:900}]){
    await page.setViewportSize(viewport);
    expect(await content.evaluate(e=>e.scrollWidth<=e.clientWidth+1)).toBe(true);
    await expect(rows.last().locator('.swap-impact')).toHaveText(
      viewport.width === 1366 ? 'Draft advantage 0.000 → +0.222 (+0.222)' : change, {useInnerText:true});
    if(mode==='open')await content.screenshot({path:'test-results/swaps-'+viewport.width+'.png'});
  }
  await panel.getByRole('button',{name:'Show all'}).click();
  await expect(rows).toHaveCount(119);
  await expect(panel).toContainText('Largest increase first.');
  await expect(rows.first().locator('.swap-change')).toHaveText(change);
  await panel.getByRole('button',{name:'Show less'}).click();
  await expect(rows).toHaveCount(4);
  if(mode==='open')await panel.getByRole('button',{name:'Enemy swaps'}).click();
  else {
    const enemy = page.getByRole('button',{name:/View suggested swap.*Enemy swaps, Change in draft advantage −0.222/}).first();
    await enemy.focus();
    await expect(page.getByRole('tooltip')).toContainText('Change in draft advantage −0.222');
    await enemy.press('Enter');
    await expect(panel.getByRole('button',{name:'Enemy swaps'})).toHaveAttribute('aria-pressed','true');
    await expect(rows.last()).toBeFocused();
  }
  if(mode==='open')await expect(panel).toContainText('Select at least two');
  else {
    await expect(rows.first().locator('.swap-change')).toHaveText('Change in draft advantage −0.089');
    await expect(panel).toContainText(enemyHint);
    await page.setViewportSize({width:1366,height:768});
    await panel.getByRole('button',{name:'Show all'}).click();
    await expect(panel).toContainText('Largest decrease first.');
    await expect(comparison).toBeVisible();
    await expect(comparison).toHaveText('Draft advantage 0.000 → −0.222 (−0.222)');
  }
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
    await panel.locator('.swap-toggle').click();
    const top=page.locator('[data-drop-team="ally"][data-drop-role="Top"]');
    const jungle=page.locator('[data-drop-team="ally"][data-drop-role="Jungle"]');
    const details=panel.locator('.swap-content');
    await expect(details).toBeVisible();
    const edge=await page.locator('.primary-pick').evaluateAll(nodes=>Math.max(...nodes.map(n=>n.getBoundingClientRect().right)));
    expect((await details.boundingBox())!.x).toBeGreaterThan(edge);
    await top.locator('.tile-selected').dragTo(jungle);
    await expect(jungle.locator('.tile-selected')).toHaveAttribute('data-champion','58');
    await expect(top.locator('.tile-selected')).toHaveAttribute('data-champion','64');
    await expect(panel.locator('.swap-toggle')).toHaveAttribute('aria-expanded','false');
  }
});

test.describe('touch indicators',()=>{
  test.use({hasTouch:true,viewport:{width:390,height:844}});
  test('a newer Room version dismisses an open touch confirmation',async({page})=>{
    const state=swapFixture(2);
    await page.clock.install();
    await page.goto('/');
    await page.evaluate(state=>{
      localStorage.setItem('draftroom-demo',JSON.stringify({id:'touch',slug:'touch',name:'Live',state,version:0,host_id:'local-player'}));
      localStorage.setItem('draftroom-current','touch');
    },state);
    await page.goto('/rooms/touch/draft');
    await page.locator('.swap-indicator').first().tap();
    await expect(page.getByRole('button',{name:'Swap champions'})).toBeVisible();
    await expect(page.locator('.swap-confirm')).toContainText('Change in draft advantage +0.022');
    await page.evaluate(()=>{
      const latest=JSON.parse(localStorage.getItem('draftroom-demo')!);
      latest.version++;
      latest.state.picks.ally.pop();
      localStorage.setItem('draftroom-demo',JSON.stringify(latest));
    });
    await page.clock.fastForward(21000);
    await expect(page.locator('.tile-selected')).toHaveCount(1);
    await expect(page.locator('.swap-confirm')).toHaveCount(0);
    await expect(page.locator('.swap-indicator')).toHaveCount(0);
  });
  test('enemy-only swaps use the raw threshold and require explicit touch confirmation',async({page})=>{
    const state=swapFixture(2);
    state.picks={ally:[],enemy:state.picks.ally};
    state.rolePools={enemy:state.rolePools!.ally};
    const room={id:'tiny',slug:'tiny',name:'Threshold',state,version:0,host_id:'local-player'};
    await page.goto('/');
    for(const delta of [1.79,1.8]){
      // The two values both display as −0.020, but only the second reaches 0.020.
      state.dataset.pairs.find(p=>p.delta2)!.delta2=delta;
      await page.evaluate(r=>{
        localStorage.setItem('draftroom-demo',JSON.stringify(r));
        localStorage.setItem('draftroom-current',r.slug);
      },room);
      await page.goto('/rooms/tiny/draft');
      const panel=page.locator('.swap-panel'),markers=page.locator('.swap-indicator');
      await expect(page.locator('.tile-selected')).toHaveCount(2);
      await expect(panel).toHaveCount(0);
      if(delta<1.8){
        await expect(markers).toHaveCount(0);
        continue;
      }
      await expect(markers).toHaveCount(2);
      await markers.first().tap();
      const confirm=page.getByRole('dialog',{name:'Swap Renekton and Lee Sin'});
      await expect(confirm).toContainText('Change in draft advantage −0.020');
      await expect(confirm).toContainText('immediately');
      expect(await page.evaluate(()=>JSON.parse(localStorage.getItem('draftroom-demo')!))).toEqual(room);
      await confirm.getByRole('button',{name:'Cancel'}).tap();
      await expect(confirm).toHaveCount(0);
      await markers.last().tap();
      await confirm.getByRole('button',{name:'Swap champions'}).tap();
      await expect(markers).toHaveCount(0);
      await expect(page.locator('[data-drop-team="enemy"][data-drop-role="Top"] .tile-selected')).toHaveAttribute('data-champion','64');
    }
  });
});

for (const mode of ['immediate','propose','stale','complex'] as const) test('portrait action '+mode,async({page})=>{
  const state=swapFixture(mode==='complex'?3:2);
  if(mode==='complex'){
    // Only a three-way rotation satisfies the destination pools.
    state.rolePools={ally:{Top:['103'],Jungle:['58'],Mid:['64']}};
  }
  if(mode==='propose'){
    state.players=[
      {id:'peer',name:'Top player',role:'Top',pool:['64']},
      {id:'local-player',name:'Jungler',role:'Jungle',pool:['58']}
    ];
  }
  const room={id:'action',slug:'action',name:'Swap test',state,version:0,host_id:mode==='propose'?'peer':'local-player'};
  await page.goto('/');
  await page.evaluate(r=>{
    localStorage.setItem('draftroom-demo',JSON.stringify(r));
    localStorage.setItem('draftroom-current',r.slug);
  },room);
  await page.goto('/rooms/action/draft');
  const markers=page.locator('.swap-indicator');
  await expect(markers).toHaveCount(mode==='complex'?3:2);
  if(mode==='complex'){
    await expect(page.getByRole('button',{name:'View swaps'})).toBeVisible();
    await markers.first().click();
    await expect(page.locator('.swap-row')).toBeFocused();
  }else{
    await expect(page.locator('.swap-panel')).toHaveCount(0);
    await markers.first().hover();
    await expect(page.getByRole('tooltip')).toContainText(mode==='propose'?'Click to propose swap':'Click to swap');
    if(mode==='stale')await page.evaluate(()=>{
      const room=JSON.parse(localStorage.getItem('draftroom-demo')!);
      room.version++;
      room.state.picks.ally.pop();
      localStorage.setItem('draftroom-demo',JSON.stringify(room));
    });
    await markers.first().click();
    if(mode==='immediate'){
      await expect(page.locator('[data-drop-team="ally"][data-drop-role="Top"] .tile-selected')).toHaveAttribute('data-champion','64');
      await expect(markers).toHaveCount(0);
      return;
    }
    if(mode==='stale'){
      await expect(markers).toHaveCount(0);
      await expect(page.locator('.tile-selected')).toHaveCount(1);
      expect(await page.evaluate(()=>JSON.parse(localStorage.getItem('draftroom-demo')!).version)).toBe(1);
      return;
    }
    await expect(page.getByRole('dialog',{name:'Champion swap pending'})).toBeVisible();
    const [request]=await page.evaluate(()=>JSON.parse(localStorage.getItem('draftroom-pick-swaps-action')!));
    expect(request).toMatchObject({from_role:'Jungle',to_role:'Top',from_accepted:true,to_accepted:false});
    expect(Date.parse(request.expires_at)-Date.parse(request.created_at)).toBe(5000);
  }
  expect(await page.evaluate(()=>JSON.parse(localStorage.getItem('draftroom-demo')!).state)).toEqual(state);
});
