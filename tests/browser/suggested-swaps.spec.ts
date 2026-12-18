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
  await panel.locator('summary').click();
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
  await panel.getByRole('button',{name:'Enemy swaps'}).click();
  if(mode==='open')await expect(panel).toContainText('Select at least two');
  else await expect(rows.first()).toContainText('Enemy gain +');
  expect(await page.evaluate(()=>JSON.parse(localStorage.getItem('draftroom-demo')!))).toEqual(room);
  if(mode==='open'){
    await panel.getByRole('button',{name:'Allied swaps'}).click();
    await page.getByRole('button',{name:'Undo',exact:true}).click();
    await expect(rows).toHaveCount(0);
    await page.getByRole('button',{name:'Redo',exact:true}).click();
    await expect(rows).toHaveCount(4);
  }
});
