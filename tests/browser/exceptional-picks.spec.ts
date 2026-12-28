import {test,expect} from '@playwright/test';
import {champions,initialState} from '../../src/data/provider';
import {ROLES,type Pair} from '../../src/domain/types';
import {mkdirSync} from 'node:fs';
function fixture(m=9){
 const s=initialState('local-player','Fit check');s.phase='live';s.openDraft=true;s.players[0]={id:'local-player',name:'Fit check',role:'Top',pool:champions.slice(0,3).map(c=>c.id)};
 s.picks={ally:ROLES.filter(r=>r!=='Top').map((role,i)=>({role,championId:champions[100+i].id})),enemy:ROLES.map((role,i)=>({role,championId:champions[110+i].id}))};
 const context=[...s.picks.ally,...s.picks.enemy].slice(0,m);s.picks.ally=s.picks.ally.filter(p=>context.includes(p));s.picks.enemy=s.picks.enemy.filter(p=>context.includes(p));s.picks.ally.push({role:'Top',championId:champions[2].id});
 s.roleCatalogue!.entries=champions.slice(0,40).map(c=>({championId:c.id,role:'Top',lanePercent:100,games:10000,pickPercent:1}));
 s.dataset.pairs=champions.slice(0,40).flatMap((c,i)=>context.map(o=>({candidateChampionId:c.id,candidateRole:'Top',otherChampionId:o.championId,otherRole:o.role,relation:s.picks.ally.includes(o)?'with':'vs',delta2:i===0?2:i===1?-2:0,games:625} as Pair)));
 s.dataset.pairs.push(...s.dataset.pairs.map(p=>({...p,candidateChampionId:p.otherChampionId,candidateRole:p.otherRole,otherChampionId:p.candidateChampionId,otherRole:p.candidateRole,delta2:p.relation==='vs'?-p.delta2!:p.delta2})));
 return {id:'fit-browser',slug:'fit-check',name:"Fit check's room",host_id:'local-player',version:0,state:s};
}
async function seed(page:import('@playwright/test').Page, m=9, team:'ally'|'enemy'='ally'){
  const room=fixture(m);
  const s=room.state;
  if(team==='enemy'){
    s.picks={ally:s.picks.enemy,enemy:s.picks.ally};
    s.rolePools={enemy:{Top:s.players[0].pool}};
    s.players[0].role=null;
  }
  await page.goto('/');
  await page.evaluate(room=>{
    localStorage.setItem('draftroom-demo',JSON.stringify(room));
    localStorage.setItem('draftroom-current',room.slug);
  },room);
  await page.goto('/rooms/fit-check/draft');
  await expect(page.getByRole('heading',{name:'Draft board',exact:true})).toBeVisible();
}
const cell=(p:import('@playwright/test').Page)=>p.getByRole('region',{name:'Top ally picks',exact:true});
test('exceptional positive and negative fits show clear hover details, selection remains first and motion can be reduced',async({page})=>{
 await page.setViewportSize({width:1440,height:1600});await seed(page);
 const positive=cell(page).locator(`[data-champion="${champions[0].id}"]`),negative=cell(page).locator(`[data-champion="${champions[1].id}"]`);
 await expect(positive).toHaveAttribute('data-fit','positive');await expect(negative).toHaveAttribute('data-fit','negative');await expect(cell(page).locator('.draft-champion-tile').first()).toHaveAttribute('data-champion',champions[2].id);
 await positive.hover();await expect(page.getByRole('tooltip')).toContainText('Excellent fit');await expect(page.getByRole('tooltip')).toContainText('above the typical available Top option');await expect(page.getByRole('tooltip').locator('.fit-explanation')).not.toContainText('Provisional');
 await positive.locator('.champion-choice').click();await expect(cell(page).locator('.draft-champion-tile').first()).toHaveAttribute('data-champion',champions[0].id);await expect(positive).toHaveClass(/tile-selected.*fit-positive/);
 await negative.hover();await expect(page.getByRole('tooltip')).toContainText('Poor fit');await expect(page.getByRole('tooltip')).toContainText('below the typical available Top option');
 await page.emulateMedia({reducedMotion:'reduce'});await expect(positive).toHaveCSS('animation-name','none');
 const dir=process.env.DRAFT_REVIEW_SCREENSHOTS??'test-results';mkdirSync(dir,{recursive:true});await page.screenshot({path:dir+'/exceptional-fit-desktop.png',fullPage:true});await page.setViewportSize({width:390,height:844});await positive.hover();await expect(page.getByRole('tooltip')).toContainText('Excellent fit');expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);await page.screenshot({path:dir+'/exceptional-fit-mobile.png',fullPage:true});
});
test('partial fits use the fixed nine-slot threshold and wholly missing interactions suppress the fit signal',async({page})=>{
 await seed(page,3);await expect(cell(page).locator('[data-fit]')).toHaveCount(0);await seed(page,6);const positive=cell(page).locator(`[data-champion="${champions[0].id}"]`);await expect(positive).toHaveAttribute('data-fit','positive');await positive.hover();await expect(page.getByRole('tooltip')).toContainText('Excellent fit (Provisional)');await expect(page.getByRole('tooltip')).toContainText('6 / 9 pairs');
 await positive.locator('.champion-choice').click();
 await expect(positive).toHaveClass(/tile-selected/);
 await page.evaluate(id=>{const r=JSON.parse(localStorage.getItem('draftroom-demo')!);const first=r.state.dataset.pairs.find((p:Pair)=>p.candidateChampionId===id) as Pair;r.state.dataset.pairs=r.state.dataset.pairs.filter((p:Pair)=>!(p.relation===first.relation&&((p.candidateChampionId===first.candidateChampionId&&p.otherChampionId===first.otherChampionId&&p.candidateRole===first.candidateRole&&p.otherRole===first.otherRole)||(p.candidateChampionId===first.otherChampionId&&p.otherChampionId===first.candidateChampionId&&p.candidateRole===first.otherRole&&p.otherRole===first.candidateRole))));localStorage.setItem('draftroom-demo',JSON.stringify(r));},champions[0].id);await page.reload();
 await expect(positive).toHaveClass(/tile-selected/);
 await expect(positive).not.toHaveAttribute('data-fit','positive');
 expect(await positive.evaluate(el=>getComputedStyle(el,'::after').content)).toBe('none');
});

for(const team of ['ally','enemy'] as const) {
  test(`Compact ${team} fits move from the candidate portrait to the selected base`, async ({page})=>{
    await seed(page,9,team);
    const top=page.getByRole('region',{name:`Top ${team} picks`,exact:true});
    const selected=top.locator('.tile-selected');
    const portrait=selected.locator('.champion-choice');
    const base=()=>selected.evaluate(el=>{
      const bar=getComputedStyle(el,'::after');
      return {
        content:bar.content, color:bar.backgroundColor, height:bar.height,
        ratio:parseFloat(bar.width)/el.getBoundingClientRect().width,
        gap:parseFloat(bar.top)-el.getBoundingClientRect().height,
        shadow:bar.boxShadow, events:bar.pointerEvents
      };
    });
    await expect(selected).toHaveAttribute('data-champion',champions[2].id);
    expect((await base()).content).toBe('none');
    const gold=await portrait.evaluate(el=>getComputedStyle(el,'::after').borderColor);
    for(const kind of ['positive','negative']) {
      const candidate=top.locator(`.draft-options [data-fit="${kind}"]`).first();
      const button=candidate.locator('.champion-choice');
      await expect(candidate).toHaveCSS('outline-style','none');
      await expect(candidate).toHaveCSS('box-shadow','none');
      const color=await candidate.locator('.tile-score').evaluate(el=>getComputedStyle(el).color);
      expect(await button.evaluate(el=>getComputedStyle(el,'::after').border)).toBe('2px solid '+color);
      await button.focus();
      await expect(page.getByRole('tooltip')).toContainText(kind==='positive'?'Excellent fit':'Poor fit');
      await button.press('Enter');
      await expect(selected).toHaveAttribute('data-fit',kind);
      await expect(selected).toHaveCSS('outline-style','none');
      await expect(selected).toHaveCSS('animation-name','none');
      expect(await portrait.evaluate(el=>getComputedStyle(el,'::after').borderColor)).toBe(gold);
      for(const [width,height] of [[1366,768],[1920,1080],[390,844]]) {
        await page.setViewportSize({width,height});
        const bar=await base();
        expect(bar.color).toBe(color);
        expect(bar.ratio).toBeCloseTo(.75,2);
        expect(bar.height).toBe(width===390?'3px':'4px');
        expect(bar.gap).toBeCloseTo(width===390?1:2,1);
        expect(bar.shadow).not.toBe('none');
        expect(bar.events).toBe('none');
      }
    }
    await top.locator('.remove-pick').click();
    await expect(selected).toHaveCount(0);
    // At 390 px the third candidate moves into the expanded pool.
    await top.locator('.pool-more').press('Enter');
    const former=top.locator('.pool-grid [data-fit="negative"]');
    await expect(former).toBeVisible();
    await expect(former).toHaveCSS('outline-style','none');
  });
}
