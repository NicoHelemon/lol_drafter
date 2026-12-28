import { createGuestRoom } from './create-room';
import {test,expect,type Page} from '@playwright/test';
import {makePickSwap} from '../../src/domain/pickSwaps';
import {ROLES,type Room,type State,type RoleSwapRequest} from '../../src/domain/types';
import {makeRoleSwap} from '../../src/domain/roleSwaps';
import {DEMO_MODEL} from '../../src/domain/shrinkage';
import {mkdirSync} from 'node:fs';
test.use({viewport:{width:1440,height:1360}});
function fixture(options:{emptyReceiver?:boolean;missing?:boolean}={}) {
 const state:State={shrinkage:{...DEMO_MODEL},phase:'live',side:'blue',players:[],picks:{ally:[],enemy:[]},bans:{ally:Array(5).fill(null),enemy:Array(5).fill(null)},history:[],dataset:{id:'synthetic-hover-fixture',patch:'Test',tier:'Emerald+',source:'Synthetic browser fixture',importedAt:new Date().toISOString(),fictional:true,pairs:[]}};
 state.players=[{id:'local-player',name:'Nico',role:'Mid',pool:['103','7','61']},
  {id:'top-player',name:'Chloe',role:'Top',pool:['31']},
  {id:'jungle-player',name:'Alex',role:'Jungle',pool:['64']},
  {id:'bottom-player',name:'Sam',role:'ADC',pool:['202']},
  {id:'support-player',name:'Lou',role:'Support',pool:['89']}];
 state.picks={ally:ROLES.map((role,i)=>({role,championId:['31','64','103','202','89'][i]})).filter(p=>!options.emptyReceiver||p.role!=='Mid'),
  enemy:ROLES.map((role,i)=>({role,championId:['122','56','84','51','267'][i]}))};
 state.dataset={...state.dataset,id:'synthetic-hover-fixture',source:'Synthetic browser fixture',fictional:true,pairs:[]};
 for(const candidate of ['103','7','61']){
  const offset=candidate==='7'?2:candidate==='61'?1:0;
  state.picks.enemy.forEach((p,i)=>state.dataset.pairs.push({relation:'vs',candidateChampionId:candidate,candidateRole:'Mid',otherChampionId:p.championId,otherRole:p.role,delta2:[-2.82,3.41,-.72,0,1.5][i]+offset,games:625}));
  state.picks.ally.filter(p=>p.role!=='Mid').forEach((p,i)=>state.dataset.pairs.push({relation:'with',candidateChampionId:candidate,candidateRole:'Mid',otherChampionId:p.championId,otherRole:p.role,delta2:[1.6,-.1,2.25,1.17][i]+offset,games:625}));
 }
 if(options.missing)state.dataset.pairs=state.dataset.pairs.filter(p=>!(p.candidateChampionId==='103'&&p.relation==='with'&&p.otherRole==='Top'));
 return {id:'browser-draft',slug:'draft-ui-room',name:"Nico's room",host_id:'local-player',version:0,state} satisfies Room;
}
async function seed(page:Page,options:{emptyReceiver?:boolean;missing?:boolean;request?:'incoming'|'outgoing'}={}){
 const room=fixture(options),q=options.request ? makePickSwap(room,options.request==='incoming'?'Top':'Mid',options.request==='incoming'?'Mid':'Top',options.request==='incoming'?'top-player':'local-player') : null;
 await page.goto('/');await page.evaluate(({room,q})=>{
  localStorage.setItem('draftroom-demo',JSON.stringify(room));localStorage.setItem('draftroom-current',room.slug);
  if(q)localStorage.setItem(`draftroom-pick-swaps-${room.id}`,JSON.stringify([{...q,created_at:new Date().toISOString(),expires_at:new Date(Date.now()+5000).toISOString()}]));
 },{room,q});
 await page.goto(`/rooms/${room.slug}/draft`);
 await expect(page.getByRole('heading',{name:'Draft board',exact:true})).toBeVisible();
 return room;
}
const cell=(page:Page,role:string,team='ally')=>page.getByRole('region',{name:`${role} ${team} picks`,exact:true});
const state=(page:Page)=>page.evaluate(()=>JSON.parse(localStorage.getItem('draftroom-demo')!).state);

test('compact candidates keep the selected size and hover shows nine adjusted, role-aligned contributions',async({page})=>{
 await page.setViewportSize({width:1440,height:1360});await seed(page);
 const mid=cell(page,'Mid'),selected=mid.locator('[data-champion="103"]'),candidate=mid.locator('[data-champion="7"]');
 expect((await selected.boundingBox())!.width).toBeGreaterThan((await candidate.boundingBox())!.width);
 expect((await candidate.boundingBox())!.width).toBeGreaterThanOrEqual(40);
 expect((await mid.getByRole('button',{name:'Add Mid candidates'}).boundingBox())!.width).toBeGreaterThanOrEqual(27);
 expect(await mid.locator('.draft-champion-tile').first().getAttribute('data-champion')).toBe('103');
 await selected.hover();const tooltip=page.getByRole('tooltip');
 await expect(tooltip).toContainText('9 / 9 pairs');await expect(tooltip).toContainText('+0.17');
 await expect(tooltip.locator('.contribution-row')).toHaveCount(5);
 await expect(tooltip.locator('.contribution-matrix .portrait')).toHaveCount(9);
 await expect(tooltip.getByLabel(/With Top Cho.Gath/)).toContainText('+0.40');
 await expect(tooltip.getByLabel(/Against Top Darius/)).toContainText('-0.71');
 await expect(tooltip.getByLabel(/Against Top Darius/).locator('b')).toHaveClass('negative');
 await expect(tooltip.getByLabel(/With Top Cho.Gath/).locator('b')).toHaveClass('positive');
 await expect(tooltip.getByLabel(/Against Bottom Caitlyn/).locator('b')).toHaveClass('neutral');
 await expect(tooltip.getByLabel('With Mid: candidate role')).toHaveText('Self');
 await expect(tooltip.locator('.advantage-preview')).toHaveCount(0);
 await expect(tooltip.locator('.coverage-note')).toContainText('One direction missing');
 expect(await tooltip.innerText()).not.toContain('×');
 const screenshots=process.env.DRAFT_REVIEW_SCREENSHOTS ?? 'test-results';
 mkdirSync(screenshots,{recursive:true});
 await page.screenshot({path:`${screenshots}/draft-contributions-desktop.png`,fullPage:true});
 await selected.getByRole('button').focus();await candidate.hover();
 await expect(page.getByRole('tooltip')).toHaveCount(1);await expect(page.getByRole('tooltip')).toContainText('LeBlanc');
 await page.locator('header a.brand').hover();await expect(page.getByRole('tooltip')).toHaveCount(0);
 await page.keyboard.press('Tab');
 await selected.getByRole('button').focus();await expect(page.getByRole('tooltip')).toBeVisible();
 await page.keyboard.press('Escape');await expect(page.getByRole('tooltip')).toHaveCount(0);
 await page.setViewportSize({width:390,height:844});await selected.hover();
 const box=(await page.getByRole('tooltip').boundingBox())!;
 expect(box.x).toBeGreaterThanOrEqual(0);expect(box.x+box.width).toBeLessThanOrEqual(390);
 expect(box.y).toBeGreaterThanOrEqual(0);expect(box.y+box.height).toBeLessThanOrEqual(844);
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
 await page.screenshot({path:`${screenshots}/draft-contributions-mobile.png`,fullPage:true});
 await page.locator('header a.brand').hover();await selected.hover();
 await expect(page.getByRole('tooltip')).toBeVisible();await page.keyboard.press('Escape');
 await expect(page.getByRole('tooltip')).toHaveCount(0);
});
test('hover preserves missing values and real zeros, and opening it does not change picks',async({page})=>{
 const room=await seed(page,{missing:true});await cell(page,'Mid').locator('[data-champion="103"]').hover();
 const tooltip=page.getByRole('tooltip');await expect(tooltip).toContainText('8 / 9 pairs');
 await expect(tooltip.getByLabel(/With Top Cho.Gath/)).toContainText('N/A');
 await expect(tooltip.getByLabel(/Against Bottom Caitlyn/)).toContainText('+0.00');
 expect((await state(page)).picks).toEqual(room.state.picks);
});
test('team summary and candidate preview include the changed contributions of other allies',async({page})=>{
 await seed(page);
 await page.evaluate(()=>{
  const r=JSON.parse(localStorage.getItem('draftroom-demo')!);
  r.state.dataset.pairs.push(...[['103',2],['7',8]].map(([id,delta])=>({relation:'with',candidateChampionId:'31',candidateRole:'Top',otherChampionId:id,otherRole:'Mid',delta2:delta,games:625})));
  localStorage.setItem('draftroom-demo',JSON.stringify(r));
 });
 await page.reload();
 const summary=page.getByRole('group',{name:'Allies, blue side',exact:true});
 await expect(summary.getByRole('button')).toContainText('5/5 picks');
 await expect(summary.locator('strong')).toHaveCount(0);
 await summary.getByRole('button').click();
 await expect(summary).toContainText('Provisional');
 await expect(summary).toContainText('13/45 pairs');await expect(summary).toContainText('5 scored');
 await page.keyboard.press('Escape');
 const before=(await state(page)).picks;
 await cell(page,'Mid').locator('[data-champion="7"]').hover();
 const preview=page.getByRole('tooltip').getByLabel('Draft advantage preview');
 await expect(preview.locator('.replacement-caption')).toHaveText('Ahri → LeBlanc');
 await expect(preview.locator('.portrait')).toHaveCount(2);
 await expect(preview.locator('.advantage-comparison b')).toHaveText(['+0.09','+0.36']);
 await expect(page.locator('.advantage-label b')).toHaveText('+0.09');
 await expect(page.getByRole('tooltip')).toContainText('Individual score');
 expect((await state(page)).picks).toEqual(before);
 const screenshots=process.env.DRAFT_REVIEW_SCREENSHOTS ?? 'test-results';mkdirSync(screenshots,{recursive:true});
 await page.screenshot({path:`${screenshots}/team-candidate-preview.png`,fullPage:true});
 await cell(page,'Mid').getByRole('button',{name:'Pick LeBlanc Mid ally',exact:true}).click();
 await expect(page.locator('.advantage-label b')).toHaveText('+0.36');
 await page.getByRole('button',{name:'Score details'}).click();
 await expect(page.getByRole('note',{name:'How scores work'})).toContainText('Demo k = 625');
 await page.setViewportSize({width:390,height:844});
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
});
test('dragging the full role panel onto an allied card requests consent and carries the champion after acceptance',async({page})=>{
 await seed(page);
 const handle=page.getByRole('button',{name:'Move your Mid role',exact:true}),box=(await handle.boundingBox())!;
 const target=cell(page,'Top'),targetBox=(await target.boundingBox())!;
 await expect(cell(page,'Mid').locator('.identity-name')).toHaveText('Nico');await expect(handle).toContainText('Mid');
 expect(box.height).toBeGreaterThanOrEqual((await cell(page,'Mid').boundingBox())!.height);
 await handle.dragTo(target,{sourcePosition:{x:6,y:box.height-8},targetPosition:{x:targetBox.width-8,y:targetBox.height-8}});
 await expect(page.getByRole('dialog',{name:'Role swap pending'})).toBeVisible();
 // SwapPrompt uses its established accessible dialog title.
 await expect(page.getByRole('dialog')).toContainText('keeps their selected champion');
 expect((await state(page)).players.find((p:{id:string})=>p.id==='local-player').role).toBe('Mid');
 await page.getByRole('dialog').getByRole('button',{name:'Cancel',exact:true}).click();
 await expect(page.getByRole('dialog')).toHaveCount(0);
 const room=fixture();const q=makeRoleSwap(room,'top-player','Mid');
 await page.evaluate(q=>{localStorage.setItem(`draftroom-swaps-browser-draft`,JSON.stringify([{...q,created_at:new Date().toISOString(),expires_at:new Date(Date.now()+5000).toISOString()}]));},q);
 await page.reload();await page.getByRole('dialog').getByRole('button',{name:'Accept',exact:true}).click();
 await expect(cell(page,'Top').locator('.tile-selected')).toHaveAttribute('data-champion','103');
 await expect(cell(page,'Mid').locator('.tile-selected')).toHaveAttribute('data-champion','31');
 await expect(page.getByRole('button',{name:'Move your Top role',exact:true})).toBeEnabled();
 expect((await state(page)).players.find((p:{id:string})=>p.id==='local-player').pool).toEqual(['103','7','61']);
 const screenshots=process.env.DRAFT_REVIEW_SCREENSHOTS??'test-results';mkdirSync(screenshots,{recursive:true});
 await page.screenshot({path:`${screenshots}/live-role-swap.png`,fullPage:true});
});
test('role movement uses only drag and carries anonymous picks back',async({page})=>{
 await seed(page);await page.evaluate(()=>{const r=JSON.parse(localStorage.getItem('draftroom-demo')!);r.state.players=r.state.players.filter((p:{id:string})=>p.id!=='jungle-player');localStorage.setItem('draftroom-demo',JSON.stringify(r));});await page.reload();
 const handle=page.getByRole('button',{name:'Move your Mid role',exact:true});
 await handle.click({position:{x:4,y:4}});await expect(cell(page,'Jungle')).not.toHaveClass(/role-drop-target/);
 await expect(cell(page,'Mid').getByRole('button',{name:'Move Ahri ally',exact:true})).toHaveCount(0);await expect(cell(page,'Mid').getByRole('button',{name:'Remove Ahri ally',exact:true})).toBeEnabled();
 const box=(await handle.boundingBox())!,target=cell(page,'Jungle'),targetBox=(await target.boundingBox())!;
 await handle.dragTo(target,{sourcePosition:{x:6,y:box.height-8},targetPosition:{x:targetBox.width-8,y:targetBox.height-8}});
 await expect(cell(page,'Jungle').locator('.tile-selected')).toHaveAttribute('data-champion','103');await expect(cell(page,'Mid').locator('.tile-selected')).toHaveAttribute('data-champion','64');await expect(page.getByRole('dialog')).toHaveCount(0);
});
test('role and popularity filters work in lobby and draft while keeping selected off-role candidates visible',async({page})=>{
 await page.goto('/');await createGuestRoom(page, 'Filter check');await page.evaluate(()=>{const r=JSON.parse(localStorage.getItem('draftroom-demo')!);delete r.state.draftMode;delete r.state.openDraft;localStorage.setItem('draftroom-demo',JSON.stringify(r));});await page.reload();
 await page.getByRole('group',{name:'Top role',exact:true}).getByRole('button',{name:'Join',exact:true}).click();
 await page.getByRole('button',{name:'Add champion to Top pool'}).click();
 await expect(page.getByRole('button',{name:'Filter Top',exact:true})).toHaveAttribute('aria-pressed','true');
 await expect(page.getByRole('button',{name:'Sort by popularity',exact:true})).toHaveAttribute('aria-pressed','true');
 await page.getByRole('button',{name:'Filter Mid',exact:true}).click();
 await expect(page.getByRole('button',{name:'Ahri',exact:true})).toBeVisible();
 await expect(page.getByRole('button',{name:'Renekton',exact:true})).toHaveCount(0);
 await page.getByRole('button',{name:'Ahri',exact:true}).click();
 await page.getByRole('button',{name:'Filter Top',exact:true}).click();
 await expect(page.getByRole('button',{name:'Ahri',exact:true})).toBeVisible();
 await page.getByRole('button',{name:'Sort by popularity',exact:true}).click();
 await expect(page.getByRole('button',{name:'Sort by popularity',exact:true})).toHaveAttribute('aria-pressed','true');
 await expect(page.getByRole('button',{name:'Sort alphabetically',exact:true})).toHaveAttribute('aria-pressed','false');
 expect(await page.locator('.champion-grid .champion').first().innerText()).toContain('Renekton');
 const screenshots=process.env.DRAFT_REVIEW_SCREENSHOTS??'test-results';mkdirSync(screenshots,{recursive:true});
 await page.screenshot({path:`${screenshots}/champion-filters.png`,fullPage:true,animations:'disabled'});
 await page.getByRole('button',{name:'Sort alphabetically',exact:true}).click();
 await page.getByRole('button',{name:'Filter Top',exact:true}).click();
 await page.getByRole('button',{name:'Close',exact:true}).click();await page.getByRole('button',{name:'Start draft'}).click();
 await page.getByRole('button',{name:'Add Top candidates'}).click();
 await expect(page.getByRole('button',{name:'Filter Top',exact:true})).toHaveAttribute('aria-pressed','true');
 await expect(page.getByRole('button',{name:'Sort by popularity',exact:true})).toHaveAttribute('aria-pressed','true');
 await page.getByRole('button',{name:'Filter Jungle',exact:true}).click();
 await expect(page.getByRole('button',{name:'Lee Sin',exact:true})).toBeVisible();
 await page.getByRole('button',{name:'Sort by popularity',exact:true}).click();
 await page.setViewportSize({width:390,height:844});
 const controls=page.locator('.champion-filters button');await expect(controls).toHaveCount(7);
 const boxes=await controls.evaluateAll(buttons=>buttons.map(b=>({top:b.getBoundingClientRect().top,bottom:b.getBoundingClientRect().bottom})));
 expect(Math.max(...boxes.map(b=>b.top))).toBeLessThan(Math.min(...boxes.map(b=>b.bottom)));
 await page.getByRole('button',{name:'Filter Jungle',exact:true}).click();
 await expect(page.getByRole('button',{name:'Filter Jungle',exact:true})).toHaveAttribute('aria-pressed','false');
 await expect(page.getByRole('button',{name:/^Renekton\b/})).toBeVisible();
 await page.getByRole('button',{name:'Sort alphabetically',exact:true}).focus();await page.keyboard.press('Enter');
 await expect(page.getByRole('button',{name:'Sort alphabetically',exact:true})).toHaveAttribute('aria-pressed','true');
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
 await page.setViewportSize({width:320,height:740});
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
 const narrow=await controls.evaluateAll(buttons=>buttons.map(b=>b.getBoundingClientRect().top));
 expect(new Set(narrow).size).toBe(1);
 await page.screenshot({path:`${screenshots}/champion-filters-mobile.png`,fullPage:true,animations:'disabled'});
 await page.getByRole('button',{name:'Close',exact:true}).click();
 await page.getByRole('button',{name:'Add Mid enemy candidates',exact:true}).click();
 await expect(page.getByRole('button',{name:'Filter Mid',exact:true})).toHaveAttribute('aria-pressed','true');
 await expect(page.getByRole('button',{name:'Sort by popularity',exact:true})).toHaveAttribute('aria-pressed','true');
 await expect(page.getByRole('button',{name:'Ahri',exact:true})).toBeVisible();
 await expect(page.getByRole('button',{name:'Renekton',exact:true})).toHaveCount(0);
 await page.screenshot({path:`${screenshots}/mid-default-popularity.png`,fullPage:true,animations:'disabled'});
 await page.getByRole('button',{name:'Close',exact:true}).click();
 await page.getByRole('button',{name:'Ban 1 ally',exact:true}).click();
 await expect(page.locator('.role-filter-buttons button[aria-pressed=true]')).toHaveCount(0);
 await expect(page.getByRole('button',{name:'Sort by popularity',exact:true})).toHaveAttribute('aria-pressed','true');
 await expect(page.locator('.champion-grid button')).toHaveCount(173);
});
test('an uncalibrated dataset shows no raw score disguised as an adjusted one',async({page})=>{
 await seed(page);await page.evaluate(()=>{
  const r=JSON.parse(localStorage.getItem('draftroom-demo')!);delete r.state.shrinkage;localStorage.setItem('draftroom-demo',JSON.stringify(r));
 });await page.reload();
 await expect(cell(page,'Mid').locator('[data-champion="103"] .tile-score')).toContainText('N/A');
 await cell(page,'Mid').locator('[data-champion="7"]').hover();
 await expect(page.locator('.advantage-comparison b')).toHaveText(['N/A','N/A']);
 await page.getByRole('button',{name:'Score details'}).click();
 await expect(page.getByRole('note',{name:'How scores work'})).toContainText('unavailable until this dataset has a calibration');
 await page.getByRole('button',{name:'Add Mid candidates',exact:true}).click();
 await expect(page.getByRole('button',{name:'Filter Mid',exact:true})).toBeDisabled();
 await expect(page.locator('.role-filter-buttons button[aria-pressed=true]')).toHaveCount(0);
 await expect(page.getByRole('button',{name:'Sort alphabetically',exact:true})).toHaveAttribute('aria-pressed','true');
 await expect(page.getByRole('button',{name:'Sort by popularity',exact:true})).toBeDisabled();
 await expect(page.locator('.champion-grid button')).toHaveCount(173);
});
test('native drag exchanges enemy picks and rejects cross-team drops without move buttons',async({page})=>{
 await page.setViewportSize({width:1440,height:2100});await seed(page);
 await cell(page,'Top','enemy').locator('[data-champion="122"]').dragTo(cell(page,'Jungle','enemy'));
 await expect(cell(page,'Top','enemy').locator('[data-champion="56"]')).toBeVisible();
 await expect(cell(page,'Jungle','enemy').locator('[data-champion="122"]')).toBeVisible();
 const before=(await state(page)).picks;
 await cell(page,'Jungle','enemy').locator('[data-champion="122"]').dragTo(cell(page,'Top','ally'));
 expect((await state(page)).picks).toEqual(before);
 await expect(cell(page,'Jungle','enemy').getByRole('button',{name:'Move Darius enemy',exact:true})).toHaveCount(0);
 await cell(page,'Jungle','enemy').locator('[data-champion="122"]').dragTo(cell(page,'Support','enemy'));
 await expect(cell(page,'Support','enemy').locator('[data-champion="122"]')).toBeVisible();
 await expect(cell(page,'Jungle','enemy').locator('[data-champion="267"]')).toBeVisible();
 await expect(page.getByRole('combobox')).toHaveCount(0);
});
test('dragging between two allied players waits for consent and can be cancelled',async({page})=>{
 const room=await seed(page);
 await cell(page,'Mid').locator('[data-champion="103"]').dragTo(cell(page,'Top'));
 const dialog=page.getByRole('dialog',{name:'Champion swap pending'});await expect(dialog).toBeVisible();
 await expect(dialog).toContainText('Nico');await expect(dialog).toContainText('Chloe');
 expect((await state(page)).picks).toEqual(room.state.picks);
 await expect(dialog.getByRole('progressbar')).toBeVisible();
 await dialog.getByRole('button',{name:'Cancel',exact:true}).click();
 await expect(dialog).toHaveCount(0);expect((await state(page)).picks).toEqual(room.state.picks);
});
test('an allied player without a selection can receive a champion and leave the sender empty',async({page})=>{
 const room=await seed(page,{emptyReceiver:true,request:'incoming'});
 const dialog=page.getByRole('dialog',{name:'Champion swap request'});
 await expect(dialog).toContainText('Receive champion?');
 const screenshots=process.env.DRAFT_REVIEW_SCREENSHOTS ?? 'test-results';mkdirSync(screenshots,{recursive:true});
 await page.screenshot({path:`${screenshots}/champion-receive.png`,fullPage:true});
 await dialog.getByRole('button',{name:'Receive champion',exact:true}).click();
 await expect(dialog).toHaveCount(0);
 await expect(cell(page,'Mid').locator('.tile-selected')).toHaveAttribute('data-champion','31');
 await expect(cell(page,'Top').locator('.tile-selected')).toHaveCount(0);
 expect((await state(page)).players).toEqual(room.state.players);
});
test('incoming exchanges accept or decline, and the same request cannot be accepted after five seconds',async({page})=>{
 const initial=await seed(page,{request:'incoming'});
 let dialog=page.getByRole('dialog',{name:'Champion swap request'});
 await dialog.getByRole('button',{name:'Accept',exact:true}).click();
 await expect(dialog).toHaveCount(0);
 await expect(cell(page,'Mid').locator('.tile-selected')).toHaveAttribute('data-champion','31');
 await expect(cell(page,'Top').locator('.tile-selected')).toHaveAttribute('data-champion','103');
 await seed(page,{request:'incoming'});dialog=page.getByRole('dialog',{name:'Champion swap request'});
 await dialog.getByRole('button',{name:'Decline',exact:true}).click();
 expect((await state(page)).picks).toEqual(initial.state.picks);
 await seed(page,{request:'incoming'});await page.clock.install();
 await expect(page.getByRole('dialog',{name:'Champion swap request'})).toBeVisible();
 await page.clock.fastForward(5001);await expect(page.getByRole('dialog',{name:'Champion swap request'})).toHaveCount(0);
 expect((await state(page)).picks).toEqual(initial.state.picks);
});

test('selected picks stay first and non-host players can edit peer candidates but cannot select, clear or drag their picks',async({page})=>{
 await seed(page);await expect(cell(page,'Mid').locator('.draft-champion-tile').first()).toHaveAttribute('data-champion','103');await page.evaluate(()=>{const r=JSON.parse(localStorage.getItem('draftroom-demo')!);r.host_id='top-player';localStorage.setItem('draftroom-demo',JSON.stringify(r));});await page.reload();await expect(cell(page,'Top').locator('.champion-choice')).toBeDisabled();await expect(cell(page,'Top').locator('.tile-selected')).toHaveAttribute('draggable','false');await expect(cell(page,'Mid').getByRole('button',{name:'Pick Ahri Mid ally',exact:true})).toBeEnabled();await expect(cell(page,'Top').getByRole('button',{name:'Add Top candidates',exact:true})).toBeEnabled();await cell(page,'Top').getByRole('button',{name:'Add Top candidates',exact:true}).click();await page.getByRole('textbox',{name:'Search champions'}).fill('Renekton');await page.getByRole('button',{name:'Renekton',exact:true}).click();await page.getByRole('button',{name:'Close',exact:true}).click();await expect(cell(page,'Top').locator('[data-champion="58"] .champion-choice')).toBeDisabled();expect((await state(page)).picks.ally.find((p:{role:string})=>p.role==='Top').championId).toBe('31');
});
